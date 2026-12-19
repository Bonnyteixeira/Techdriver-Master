import { Injectable, NotFoundException, ConflictException, ForbiddenException, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, randomInt } from 'crypto';
import { Passageiro, PassageiroStatus, PassageiroOrigemCadastro } from './entities/passageiro.entity';
import { CreatePassageiroDto } from './dto/create-passageiro.dto';
import { UpdatePassageiroDto } from './dto/update-passageiro.dto';
import { RequestPhoneChangeDto, RequestEmailChangeDto, ConfirmOtpDto } from './dto/change-contact.dto';
import { LgpdService } from '../lgpd/lgpd.service';
import { LgpdRequestType } from '../lgpd/entities/lgpd-request.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { TrackingService } from '../tracking/tracking.service';
import { haversineKm } from '../common/utils/haversine.util';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Rating, RatingTarget } from '../ratings/entities/rating.entity';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UsersService } from '../users/users.service';
import { CredenciaisAcessoApp, prontidaoParaApp, provisionarContaApp, redefinirSenhaTemporariaApp } from '../users/acesso-app.util';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { EmailService } from '../email/email.service';
import { stripDataUriPrefix, detectImageMime } from '../common/utils/image-upload.util';

const OTP_TTL_MS = 10 * 60 * 1000;

function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export interface RequestingUser {
  role: Role;
  tenantId?: string | null;
  sub?: string;
}

function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  // TD-M03: fail-CLOSED — franquia sem tenant vinculado → 403.
  return resolveTenantScope(requester, tenantId, { adminRoles: MASTER_ROLES });
}

// Hardening P-02: campos que um PATCH /passageiros/:id administrativo pode
// alterar. tenantId/status/balance/referralCode/userId/*OtpHash/pending* NUNCA
// entram — transferência de franquia e escalada de estado são proibidas por
// esta rota. cpf/email entram mas re-validam unicidade em update(). Mesma
// filosofia de CAMPOS_MUTAVEIS_ADMIN do hardening de Motoristas.
const CAMPOS_MUTAVEIS_ADMIN = new Set([
  'name', 'email', 'phone', 'cpf', 'birthDate',
  'address', 'addressNumber', 'addressComplement', 'neighborhood',
  'city', 'state', 'zipCode', 'country',
]);

// Hardening P-09/P-15: campos internos que nunca podem trafegar numa resposta
// de API — hash/pendências de OTP, token de push e a coluna morta `balance`
// (a carteira real é `wallets`).
const CAMPOS_INTERNOS_PASSAGEIRO = [
  'phoneOtpHash', 'emailOtpHash', 'phoneOtpExpiresAt', 'emailOtpExpiresAt',
  'pendingPhone', 'pendingEmail', 'fcmToken', 'balance',
] as const;

export function toSafePassageiro<T extends Partial<Passageiro>>(passageiro: T): T {
  const safe = { ...passageiro } as Record<string, unknown>;
  for (const campo of CAMPOS_INTERNOS_PASSAGEIRO) delete safe[campo];
  return safe as T;
}

// Hardening P-10: máquina de estados do passageiro. Só transições listadas
// aqui são válidas; o resto é rejeitado com auditoria. BLOQUEADO só sai por
// papel Matriz (segurança — bloqueio costuma ser por fraude/abuso).
const TRANSICOES_VALIDAS: Record<PassageiroStatus, PassageiroStatus[]> = {
  [PassageiroStatus.PENDENTE]: [PassageiroStatus.ATIVO, PassageiroStatus.BLOQUEADO, PassageiroStatus.INATIVO],
  [PassageiroStatus.ATIVO]: [PassageiroStatus.INATIVO, PassageiroStatus.BLOQUEADO],
  [PassageiroStatus.INATIVO]: [PassageiroStatus.ATIVO, PassageiroStatus.BLOQUEADO],
  [PassageiroStatus.BLOQUEADO]: [PassageiroStatus.ATIVO, PassageiroStatus.INATIVO],
};

@Injectable()
export class PassageirosService {
  constructor(
    @InjectRepository(Passageiro)
    private readonly passageirosRepository: Repository<Passageiro>,
    @InjectRepository(Corrida)
    private readonly corridasRepository: Repository<Corrida>,
    @InjectRepository(Rating)
    private readonly ratingsRepository: Repository<Rating>,
    @InjectRepository(Tenant)
    private readonly tenantsRepository: Repository<Tenant>,
    private readonly lgpdService: LgpdService,
    private readonly auditLogsService: AuditLogsService,
    private readonly trackingService: TrackingService,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    @Optional() private readonly tenantReadiness?: TenantReadinessService,
  ) {}

  async findAll(requester: RequestingUser, tenantIdParam?: string, status?: PassageiroStatus, page = 1, limit = 20) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.passageirosRepository
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) query.andWhere('p.tenant_id = :tenantId', { tenantId });
    if (status) query.andWhere('p.status = :status', { status });

    const total = await query.getCount();
    const rows = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('p.created_at', 'DESC')
      .getMany();

    return { data: rows.map(toSafePassageiro), meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // requester opcional: usado internamente por update/block/activate/softDelete sem
  // requester (a checagem de tenant já é feita por eles, mesmo padrão de HrService).
  // P-09: nunca devolve hash/pendências de OTP, fcmToken nem a coluna morta
  // `balance` — só afeta a leitura por id/lista (Painel Master); os fluxos
  // internos de OTP leem o repositório direto.
  async findOne(id: string, requester?: RequestingUser): Promise<Passageiro> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    if (requester && !MASTER_ROLES.includes(requester.role) && passageiro.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a passageiro de outro tenant');
    }
    return toSafePassageiro(passageiro);
  }

  // Hardening P-01: o tenant do novo passageiro vem SEMPRE do JWT. Papéis Matriz
  // podem escolher (dto.tenantId, validado — existe + ATIVO); papéis franquia
  // ficam travados no requester.tenantId. dto.tenantId é ignorado nesse caso.
  // Antes: TENANT_ADMIN da franquia A criava passageiro na franquia B só
  // mandando {tenantId: B} (confirmado ao vivo).
  async create(dto: CreatePassageiroDto, requester: RequestingUser): Promise<Passageiro & { acessoApp: CredenciaisAcessoApp }> {
    const isMatriz = MASTER_ROLES.includes(requester.role);
    const tenantId = isMatriz ? (dto.tenantId ?? requester.tenantId ?? null) : (requester.tenantId ?? null);
    if (!tenantId) throw new BadRequestException('Tenant de destino não pôde ser determinado para o cadastro do passageiro');
    const tenant = await this.tenantsRepository.findOne({ where: { id: tenantId } });
    if (!tenant) throw new BadRequestException('Operação (tenant) inválida para o cadastro do passageiro');
    if (tenant.status !== TenantStatus.ATIVO) throw new BadRequestException('Operação (tenant) não está ativa');

    const existing = await this.passageirosRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('E-mail já cadastrado');
    // P-11: dedupe de CPF e telefone (o autocadastro já checa CPF — alinha as duas portas).
    const cpfLimpo = dto.cpf?.replace(/\D/g, '');
    if (cpfLimpo) {
      const cpfEmUso = await this.passageirosRepository.findOne({ where: { cpf: cpfLimpo } });
      if (cpfEmUso) throw new ConflictException('CPF já cadastrado');
    }
    if (dto.phone) {
      const telEmUso = await this.passageirosRepository.findOne({ where: { phone: dto.phone } });
      if (telEmUso) throw new ConflictException('Telefone já cadastrado');
    }

    const email = dto.email.trim();
    const referralCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    // Cadastro manual pelo painel já nasce com LOGIN DO APP: conta PASSENGER +
    // senha temporária com troca obrigatória no 1º acesso — mesma regra do
    // módulo Motoristas (users/acesso-app.util.ts). Conta e passageiro na
    // MESMA transação.
    const { saved, conta } = await this.passageirosRepository.manager.transaction(async (manager) => {
      const conta = await provisionarContaApp(manager, {
        tenantId, name: dto.name, email, phone: dto.phone, perfil: Role.PASSENGER,
      });
      if (conta.contaExistente && await manager.getRepository(Passageiro).findOne({ where: { userId: conta.user.id } })) {
        throw new ConflictException('Esta conta já tem perfil de passageiro');
      }
      const saved = await manager.getRepository(Passageiro).save(
        manager.getRepository(Passageiro).create({
          ...dto, email, tenantId, cpf: cpfLimpo ?? dto.cpf, referralCode,
          userId: conta.user.id, origemCadastro: PassageiroOrigemCadastro.PAINEL,
        }),
      );
      return { saved, conta };
    });

    const emailEnviado = await this.enviarCredenciaisApp(email, saved.name, conta.senhaTemporaria);
    // RN-LGPD-001: registrar consentimento no momento do cadastro
    void this.lgpdService.recordConsent({ userId: saved.id, tenantId: saved.tenantId, termVersion: '1.0' });
    void this.auditLogsService.log({ tenantId: saved.tenantId, userId: requester.sub, action: 'CADASTRO', resource: 'passageiro', resourceId: saved.id, metadata: { descricao: `Passageiro ${saved.name} cadastrado`, acessoApp: conta.contaExistente ? 'CONTA_EXISTENTE_VINCULADA' : 'LOGIN_TEMPORARIO_GERADO' } });
    return {
      ...toSafePassageiro(saved),
      acessoApp: {
        login: email, senhaTemporaria: conta.senhaTemporaria, contaExistente: conta.contaExistente, emailEnviado,
        ...(await prontidaoParaApp(this.tenantReadiness, tenantId, Role.PASSENGER)),
      },
    };
  }

  // Painel → "Gerar nova senha de acesso ao app" (mesma regra de Motoristas).
  async gerarAcessoApp(id: string, requester: RequestingUser): Promise<CredenciaisAcessoApp> {
    const atual = await this.findOne(id, requester);
    const email = String(atual.email ?? '').trim();
    if (!email) throw new BadRequestException('Cadastre o e-mail do passageiro antes de gerar o acesso ao app');

    const { senha, contaExistente } = await this.passageirosRepository.manager.transaction(async (manager) => {
      if (atual.userId) {
        return { senha: await redefinirSenhaTemporariaApp(manager, atual.userId), contaExistente: false };
      }
      const conta = await provisionarContaApp(manager, { tenantId: atual.tenantId, name: atual.name, email, phone: atual.phone, perfil: Role.PASSENGER });
      await manager.getRepository(Passageiro).update(id, { userId: conta.user.id });
      return { senha: conta.senhaTemporaria, contaExistente: conta.contaExistente };
    });

    const emailEnviado = await this.enviarCredenciaisApp(email, atual.name, senha);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'ACESSO_APP_GERADO', resource: 'passageiro', resourceId: id, metadata: { descricao: `Acesso ao app de ${atual.name} ${atual.userId ? 'redefinido (nova senha temporária)' : 'criado'}` } });
    return { login: email, senhaTemporaria: senha, contaExistente, emailEnviado, ...(await prontidaoParaApp(this.tenantReadiness, atual.tenantId, Role.PASSENGER)) };
  }

  private async enviarCredenciaisApp(email: string, nome: string, senha: string | null): Promise<boolean> {
    if (!senha || !this.emailService.emailEnabled) return false;
    try {
      await this.emailService.credenciaisApp(email, nome, 'PASSAGEIRO', email, senha);
      return true;
    } catch {
      return false;
    }
  }

  // Passageiro AVULSO da Central de Atendimento (auditoria A-C4). Sem e-mail
  // sintético, sem User/login, sem consentimento LGPD automático. Dedupe por
  // (tenant_id, phone): mesmo telefone no mesmo tenant reaproveita o cadastro;
  // em tenant diferente cria outro. `requester` só é usado para a trilha.
  async findOrCreateAvulso(
    params: { tenantId: string; nome: string; telefone: string },
    requester?: RequestingUser,
  ): Promise<Passageiro> {
    const telefone = (params.telefone ?? '').replace(/\D/g, '');
    if (telefone.length < 10) throw new BadRequestException('Telefone do cliente inválido (mínimo 10 dígitos).');
    const nome = params.nome?.trim();
    if (!nome) throw new BadRequestException('Nome do cliente é obrigatório.');

    const tenant = await this.tenantsRepository.findOne({ where: { id: params.tenantId } });
    if (!tenant) throw new BadRequestException('Operação (tenant) inválida para o cadastro do passageiro avulso.');
    if (tenant.status !== TenantStatus.ATIVO) throw new BadRequestException('Operação (tenant) não está ativa.');

    const reusar = async (): Promise<Passageiro | null> => {
      const atual = await this.passageirosRepository.findOne({ where: { tenantId: params.tenantId, phone: telefone } });
      if (!atual) return null;
      if (atual.name !== nome) {
        await this.passageirosRepository.update(atual.id, { name: nome });
        atual.name = nome;
      }
      return atual;
    };

    const existente = await reusar();
    if (existente) return existente;

    const referralCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const passageiro = this.passageirosRepository.create({
      tenantId: params.tenantId,
      name: nome,
      email: null,
      phone: telefone,
      userId: null,
      avulso: true,
      origemCadastro: PassageiroOrigemCadastro.CENTRAL_ATENDIMENTO,
      status: PassageiroStatus.ATIVO,
      referralCode,
    });
    let saved: Passageiro;
    try {
      saved = await this.passageirosRepository.save(passageiro);
    } catch (err) {
      // Corrida de concorrência: N atendimentos simultâneos do mesmo telefone.
      // O índice único parcial uq_passageiros_avulso_tenant_phone (migr.
      // 1700000150000) deixa só 1 nascer — os perdedores caem aqui e
      // reaproveitam a linha vencedora (nunca duplicam).
      if ((err as { code?: string }).code === '23505') {
        const vencedor = await reusar();
        if (vencedor) return vencedor;
      }
      throw err;
    }
    void this.auditLogsService.log({
      tenantId: saved.tenantId, userId: requester?.sub, action: 'CADASTRO',
      resource: 'passageiro', resourceId: saved.id,
      metadata: { descricao: `Passageiro avulso ${saved.name} criado pela Central de Atendimento`, avulso: true, origem: 'CENTRAL_ATENDIMENTO' },
    });
    return saved;
  }

  // Hardening P-02: nunca aplica o dto cru. tenantId/status/balance/referralCode
  // são ignorados (whitelist CAMPOS_MUTAVEIS_ADMIN). cpf/email trocados
  // re-validam unicidade (contra passageiros E users) e sincronizam users.*.
  async update(id: string, dto: UpdatePassageiroDto, requester: RequestingUser): Promise<Passageiro> {
    const atual = await this.findOne(id, requester);

    const patch: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(dto)) {
      if (valor === undefined) continue;
      if (!CAMPOS_MUTAVEIS_ADMIN.has(chave)) continue; // tenantId/status/etc. caem aqui
      patch[chave] = valor;
    }

    if (typeof patch.email === 'string' && patch.email !== atual.email) {
      const emailEmUso = await this.passageirosRepository.findOne({ where: { email: patch.email } });
      if (emailEmUso && emailEmUso.id !== id) throw new ConflictException('E-mail já cadastrado');
      const userEmailEmUso = await this.usersService.findByEmail(patch.email);
      if (userEmailEmUso && userEmailEmUso.id !== atual.userId) throw new ConflictException('E-mail já cadastrado');
    }
    if (typeof patch.cpf === 'string') {
      const cpfLimpo = patch.cpf.replace(/\D/g, '');
      patch.cpf = cpfLimpo;
      if (cpfLimpo !== atual.cpf) {
        const cpfEmUso = await this.passageirosRepository.findOne({ where: { cpf: cpfLimpo } });
        if (cpfEmUso && cpfEmUso.id !== id) throw new ConflictException('CPF já cadastrado');
      }
    }

    if (Object.keys(patch).length > 0) {
      await this.passageirosRepository.update(id, patch as any);
      if (atual.userId && (typeof patch.email === 'string' || typeof patch.name === 'string')) {
        const sync: { email?: string; name?: string } = {};
        if (typeof patch.email === 'string') sync.email = patch.email;
        if (typeof patch.name === 'string') sync.name = patch.name;
        await this.usersService.update(atual.userId, sync);
      }
    }

    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'ALTERACAO_CADASTRAL', resource: 'passageiro', resourceId: id, metadata: { descricao: `Cadastro de ${atual.name} atualizado`, campos: Object.keys(patch) } });
    return this.findOne(id);
  }

  // Hardening P-13: exclusão registrada (quem/quando/tenant/ip). Só MASTER/SUPER
  // no controller — mas o rastro é obrigatório.
  async softDelete(id: string, requester: RequestingUser, ip?: string): Promise<void> {
    const atual = await this.findOne(id, requester);
    await this.passageirosRepository.softDelete(id);
    void this.auditLogsService.log({
      tenantId: atual.tenantId, userId: requester.sub, action: 'EXCLUSAO', resource: 'passageiro', resourceId: id,
      metadata: { descricao: `Passageiro ${atual.name} removido (soft delete)`, email: atual.email }, ip,
    });
  }

  // Hardening P-10: transição de status via máquina de estados única. Valida a
  // origem/destino, exige papel Matriz pra sair de BLOQUEADO, e sempre audita.
  private async transitionStatus(
    id: string, alvo: PassageiroStatus, requester: RequestingUser, motivo: string | null, action: string,
  ): Promise<Passageiro> {
    const atual = await this.findOne(id, requester);
    if (atual.status === alvo) return atual; // idempotente

    if (atual.status === PassageiroStatus.BLOQUEADO && !MASTER_ROLES.includes(requester.role)) {
      throw new ForbiddenException('Somente a Matriz pode remover o bloqueio de um passageiro');
    }
    const permitidas = TRANSICOES_VALIDAS[atual.status] ?? [];
    if (!permitidas.includes(alvo)) {
      throw new BadRequestException(`Transição de status inválida: ${atual.status} → ${alvo}`);
    }

    await this.passageirosRepository.update(id, {
      status: alvo,
      blockReason: alvo === PassageiroStatus.ATIVO ? null : (motivo ?? undefined),
    });
    void this.auditLogsService.log({
      tenantId: atual.tenantId, userId: requester.sub, action, resource: 'passageiro', resourceId: id,
      metadata: { descricao: `${atual.name}: ${atual.status} → ${alvo}${motivo ? ` (${motivo})` : ''}`, statusAnterior: atual.status, statusNovo: alvo },
    });
    return this.findOne(id);
  }

  async block(id: string, reason: string, requester: RequestingUser): Promise<Passageiro> {
    return this.transitionStatus(id, PassageiroStatus.BLOQUEADO, requester, reason, 'PASSENGER_BLOCKED');
  }

  // Suspensão temporária — reaproveita PassageiroStatus.INATIVO.
  async suspend(id: string, reason: string, requester: RequestingUser): Promise<Passageiro> {
    return this.transitionStatus(id, PassageiroStatus.INATIVO, requester, reason, 'PASSENGER_SUSPENDED');
  }

  async activate(id: string, requester: RequestingUser): Promise<Passageiro> {
    return this.transitionStatus(id, PassageiroStatus.ATIVO, requester, null, 'PASSENGER_ACTIVATED');
  }

  async listActivities(tenantId: string | null, passageiroId?: string, page = 1, limit = 50) {
    const { data, meta } = await this.auditLogsService.findAll({ tenantId: tenantId ?? undefined, resource: 'passageiro', resourceId: passageiroId, page, limit });
    const ids = [...new Set(data.map((l) => l.resourceId).filter((v): v is string => !!v))];
    const passageiros = await Promise.all(ids.map((pid) => this.findOne(pid).catch(() => null)));
    const nomes = new Map(passageiros.filter(Boolean).map((p) => [p!.id, p!.name]));
    const atividades = data.map((log) => ({
      id: log.id,
      passageiroId: log.resourceId ?? '',
      passageiroNome: nomes.get(log.resourceId ?? '') ?? '—',
      tipo: log.action,
      descricao: (log.metadata as { descricao?: string } | null)?.descricao ?? log.action,
      data: log.createdAt,
    }));
    return { data: atividades, meta };
  }

  // GATE IA & INSIGHTS v2 (§1/§2/§11) — `novos`/`recorrentes`/`taxaRetencao`/
  // `concentracaoPorCidade` (Insights de Passageiros) eram derivados de
  // `GET /passageiros?limit=500` no navegador — uma franquia com mais de 500
  // passageiros cadastrados tinha até a TAXA DE RETENÇÃO calculada sobre uma
  // fração da base, não o total real. Agregado em SQL, sem cap.
  async getStats(requester: RequestingUser, tenantIdParam?: string) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.passageirosRepository
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) query.andWhere('p.tenant_id = :tenantId', { tenantId });

    const [total, ativos, bloqueados, inativos, novos, recorrentes] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.ATIVO }).getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.BLOQUEADO }).getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.INATIVO }).getCount(),
      query.clone().andWhere("p.created_at >= date_trunc('month', CURRENT_DATE)").getCount(),
      query.clone().andWhere('p.total_rides > 1').getCount(),
    ]);

    const concentracaoPorCidadeRaw = await query.clone()
      .andWhere("p.city IS NOT NULL AND p.city <> ''")
      .select('p.city', 'cidade')
      .addSelect('COUNT(*)', 'total')
      .groupBy('p.city')
      .orderBy('total', 'DESC')
      .limit(6)
      .getRawMany();

    return {
      total, ativos, bloqueados, inativos, novos, recorrentes,
      taxaRetencao: total > 0 ? (recorrentes / total) * 100 : 0,
      concentracaoPorCidade: concentracaoPorCidadeRaw.map((r) => ({ label: r.cidade, value: Number(r.total) })),
    };
  }

  // Perfil mínimo self-service do passageiro logado (GET /passengers/me) —
  // mesmo padrão de MotoristasService.getMe(). profilePhotoUrl é a selfie
  // enviada no próprio autocadastro (gravada como data URI base64 por
  // PassengerRegistrationService) — é a foto que o app mostra no avatar do
  // menu do passageiro.
  async getMe(userId: string): Promise<{ id: string; tenantId: string; name: string; profilePhotoUrl: string | null }> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    return {
      id: passageiro.id,
      tenantId: passageiro.tenantId,
      name: passageiro.name,
      profilePhotoUrl: passageiro.profilePhotoUrl,
    };
  }

  // ─── "Editar Perfil" (app passageiro) — espelha MotoristasService.getMyProfile/
  // updateMyProfile/updateMyPhoto/deleteMyPhoto 1:1, mesmo motor. ───────────

  async getMyProfile(userId: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    return {
      id: passageiro.id,
      name: passageiro.name,
      cpf: passageiro.cpf,
      birthDate: passageiro.birthDate,
      phone: passageiro.phone,
      email: passageiro.email,
      zipCode: passageiro.zipCode,
      address: passageiro.address,
      addressNumber: passageiro.addressNumber,
      addressComplement: passageiro.addressComplement,
      neighborhood: passageiro.neighborhood,
      city: passageiro.city,
      state: passageiro.state,
      profilePhotoUrl: passageiro.profilePhotoUrl,
      photoUpdatedAt: passageiro.photoUpdatedAt,
      status: passageiro.status,
      rating: passageiro.rating,
      totalRides: passageiro.totalRides,
      createdAt: passageiro.createdAt,
    };
  }

  // Nunca aceita cpf/birthDate/status/telefone/e-mail (fora do
  // UpdateMyProfileDto por design — telefone/e-mail exigem OTP, ver
  // requestPhoneChange/requestEmailChange acima; o resto é o mesmo motivo do
  // motorista). Sincroniza name com `users` também — mesmo motivo de sempre:
  // é `users.name`, não `passageiros.name`, que aparece no restante do
  // sistema autenticado por esse userId.
  async updateMyProfile(userId: string, dto: UpdateMyProfileDto, ip?: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');

    await this.passageirosRepository.update(passageiro.id, dto);

    if (dto.name) {
      await this.usersService.update(userId, { name: dto.name });
    }

    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'PERFIL_ATUALIZADO', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} atualizou o próprio perfil`, campos: Object.keys(dto) }, ip,
    });

    return this.getMyProfile(userId);
  }

  async updateMyPhoto(userId: string, photoBase64: string, ip?: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');

    const buffer = Buffer.from(stripDataUriPrefix(photoBase64), 'base64');
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
      throw new ConflictException('Envie uma imagem (JPEG ou PNG) — PDF não é aceito para foto de perfil.');
    }
    const mime = detectImageMime(buffer);
    const photoUpdatedAt = new Date();
    await this.passageirosRepository.update(passageiro.id, {
      profilePhotoUrl: `data:${mime};base64,${stripDataUriPrefix(photoBase64)}`,
      photoUpdatedAt,
    });
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'FOTO_PERFIL_ATUALIZADA', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} atualizou a foto de perfil`, tamanhoBytes: buffer.length }, ip,
    });
    return { profilePhotoUrl: `data:${mime};base64,${stripDataUriPrefix(photoBase64)}`, photoUpdatedAt, sizeBytes: buffer.length };
  }

  async deleteMyPhoto(userId: string, ip?: string): Promise<void> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    await this.passageirosRepository.update(passageiro.id, { profilePhotoUrl: null as any, photoUpdatedAt: null });
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'FOTO_PERFIL_REMOVIDA', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} removeu a foto de perfil` }, ip,
    });
  }

  // Carrinhos de motoristas próximos na Home do app (decorativo, não é
  // despacho) — reaproveita a MESMA fonte de dados que o DispatchService já
  // usa pra achar candidatos reais (TrackingService.getDriverPositions +
  // haversine), nunca posição inventada. Só devolve lat/lng/distância —
  // NUNCA driverId ou qualquer identificador, já que isto é decoração de
  // mapa pública ao passageiro, não uma lista de candidatos a corrida.
  async getNearbyDrivers(userId: string, lat: number, lng: number, radiusKm = 5): Promise<{ id: string; lat: number; lng: number; distanciaKm: number }[]> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');

    const posicoes = await this.trackingService.getDriverPositions({ role: Role.PASSENGER, tenantId: passageiro.tenantId });

    // `id` aqui é o driverId — não é PII por si só (não dá nome/telefone/
    // placa) e é necessário pro app mobile conseguir animar cada carrinho
    // suavemente entre uma consulta e a próxima (correlacionar "é o mesmo
    // carro" sem isto faria os ícones "saltarem" de posição em posição em
    // vez de deslizar). Nome/telefone/placa continuam nunca expostos aqui.
    return posicoes
      .filter((p) => p.onlineSinceMinutes !== null)
      .map((p) => ({ id: p.driverId, lat: Number(p.lat), lng: Number(p.lng), distanciaKm: haversineKm(lat, lng, Number(p.lat), Number(p.lng)) }))
      .filter((p) => p.distanciaKm <= radiusKm)
      .sort((a, b) => a.distanciaKm - b.distanciaKm)
      .slice(0, 30);
  }

  // "Destinos Recentes" na tela de Solicitar Corrida — direto do histórico
  // real de corridas do próprio passageiro (resolvido pelo JWT, nunca por
  // passageiroId vindo do cliente — GET /corridas com ?passageiroId= hoje
  // não valida isso, então esta rota nova não herda esse gap). Deduplicado
  // por endereço (a mesma corrida repetida não deve aparecer 2x na lista).
  async getRecentDestinations(userId: string, limit = 8): Promise<{ endereco: string; lat: number | null; lng: number | null }[]> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');

    const corridas = await this.corridasRepository.find({
      where: { passageiroId: passageiro.id },
      order: { createdAt: 'DESC' },
      take: 30,
      select: { destinoEndereco: true, destinoLat: true, destinoLng: true },
    });

    const vistos = new Set<string>();
    const recentes: { endereco: string; lat: number | null; lng: number | null }[] = [];
    for (const c of corridas) {
      if (!c.destinoEndereco || vistos.has(c.destinoEndereco)) continue;
      vistos.add(c.destinoEndereco);
      recentes.push({ endereco: c.destinoEndereco, lat: c.destinoLat ?? null, lng: c.destinoLng ?? null });
      if (recentes.length >= limit) break;
    }
    return recentes;
  }

  // ─── "Meu Perfil" — Minha Jornada / Sua Avaliação (BR-PERFIL-001) ─────────
  // Tudo agregado ao vivo (mesma filosofia do dashboard-corporativo/liquidação
  // — sem snapshot persistido). "Cidade" é a do próprio tenant do passageiro:
  // Passageiro pertence a UM tenant só (isolamento total por tenant_id), então
  // "cidades visitadas" não existe na arquitetura atual — mostramos a cidade
  // real da operação em vez de um contador que nunca passaria de 1.
  async getMyStats(userId: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');

    const [{ km }, ratingsCount, tenant] = await Promise.all([
      this.corridasRepository
        .createQueryBuilder('c')
        .select('COALESCE(SUM(c.distancia_km), 0)', 'km')
        .where('c.passageiro_id = :id', { id: passageiro.id })
        .andWhere('c.status = :status', { status: CorridaStatus.FINALIZADA })
        .getRawOne<{ km: string }>(),
      this.ratingsRepository.count({ where: { toUserId: userId, target: RatingTarget.PASSENGER } }),
      this.tenantsRepository.findOne({ where: { id: passageiro.tenantId } }),
    ]);

    return {
      totalRides: passageiro.totalRides,
      kmPercorridos: Number(km) || 0,
      cidade: tenant?.city ?? null,
      memberSince: passageiro.createdAt,
      rating: Number(passageiro.rating) || 0,
      ratingsCount,
    };
  }

  // ─── "Meu Perfil" — troca de telefone/e-mail (BR-PERFIL-004/005) ──────────
  // Sem infraestrutura de SMS na plataforma: o código de confirmação vai por
  // e-mail (EmailService/Resend, mesmo motor do reset de senha). Pro
  // telefone, o código vai ao e-mail JÁ cadastrado (prova posse da conta
  // logada); pro e-mail, ao e-mail NOVO (prova posse do e-mail reivindicado).
  // Nada é gravado na coluna definitiva antes da confirmação.

  async requestPhoneChange(userId: string, dto: RequestPhoneChangeDto, ip?: string): Promise<{ sentTo: string }> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    if (!passageiro.email) throw new BadRequestException('Cadastre um e-mail antes de trocar o telefone.');

    const codigo = generateOtp();
    await this.passageirosRepository.update(passageiro.id, {
      pendingPhone: dto.newPhone,
      phoneOtpHash: hashOtp(codigo),
      phoneOtpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    });
    void this.emailService.otpVerificacao(passageiro.email, passageiro.name, codigo, 'trocar o telefone da sua conta');
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'TELEFONE_TROCA_SOLICITADA', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} solicitou troca de telefone` }, ip,
    });
    return { sentTo: passageiro.email };
  }

  async confirmPhoneChange(userId: string, dto: ConfirmOtpDto, ip?: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    if (!passageiro.pendingPhone || !passageiro.phoneOtpHash || !passageiro.phoneOtpExpiresAt) {
      throw new BadRequestException('Nenhuma troca de telefone pendente.');
    }
    if (passageiro.phoneOtpExpiresAt < new Date()) {
      await this.passageirosRepository.update(passageiro.id, { pendingPhone: null, phoneOtpHash: null, phoneOtpExpiresAt: null });
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }
    if (hashOtp(dto.code) !== passageiro.phoneOtpHash) throw new BadRequestException('Código inválido.');

    await this.passageirosRepository.update(passageiro.id, {
      phone: passageiro.pendingPhone,
      pendingPhone: null, phoneOtpHash: null, phoneOtpExpiresAt: null,
    });
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'TELEFONE_ATUALIZADO', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} confirmou troca de telefone` }, ip,
    });
    return this.getMyProfile(userId);
  }

  async requestEmailChange(userId: string, dto: RequestEmailChangeDto, ip?: string): Promise<{ sentTo: string }> {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    if (dto.newEmail === passageiro.email) throw new BadRequestException('Este já é o seu e-mail atual.');

    const emailEmUso = await this.passageirosRepository.findOne({ where: { email: dto.newEmail } });
    if (emailEmUso) throw new ConflictException('E-mail já cadastrado');
    const userEmailEmUso = await this.usersService.findByEmail(dto.newEmail);
    if (userEmailEmUso) throw new ConflictException('E-mail já cadastrado');

    const codigo = generateOtp();
    await this.passageirosRepository.update(passageiro.id, {
      pendingEmail: dto.newEmail,
      emailOtpHash: hashOtp(codigo),
      emailOtpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    });
    void this.emailService.otpVerificacao(dto.newEmail, passageiro.name, codigo, 'confirmar este e-mail como o novo e-mail da sua conta');
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'EMAIL_TROCA_SOLICITADA', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} solicitou troca de e-mail` }, ip,
    });
    return { sentTo: dto.newEmail };
  }

  async confirmEmailChange(userId: string, dto: ConfirmOtpDto, ip?: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    if (!passageiro.pendingEmail || !passageiro.emailOtpHash || !passageiro.emailOtpExpiresAt) {
      throw new BadRequestException('Nenhuma troca de e-mail pendente.');
    }
    if (passageiro.emailOtpExpiresAt < new Date()) {
      await this.passageirosRepository.update(passageiro.id, { pendingEmail: null, emailOtpHash: null, emailOtpExpiresAt: null });
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }
    if (hashOtp(dto.code) !== passageiro.emailOtpHash) throw new BadRequestException('Código inválido.');

    const novoEmail = passageiro.pendingEmail;
    await this.passageirosRepository.update(passageiro.id, {
      email: novoEmail,
      pendingEmail: null, emailOtpHash: null, emailOtpExpiresAt: null,
    });
    // Sincroniza com `users` — login usa users.email, não passageiros.email
    // (mesmo motivo já documentado em updateMyProfile acima).
    await this.usersService.update(userId, { email: novoEmail });
    void this.auditLogsService.log({
      tenantId: passageiro.tenantId, userId, action: 'EMAIL_ATUALIZADO', resource: 'passageiro', resourceId: passageiro.id,
      metadata: { descricao: `${passageiro.name} confirmou troca de e-mail` }, ip,
    });
    return this.getMyProfile(userId);
  }

  // ─── "Meu Perfil" — Privacidade e Dados / "Solicitar Dados" ────────────────
  // Self-service sobre o mesmo motor de LGPD usado por "Excluir Conta" —
  // ver LgpdService.createRequest (genérico, sem controller próprio de
  // consulta/gestão exposto ao passageiro, só criação).
  async requestMyData(userId: string, ip?: string) {
    const passageiro = await this.passageirosRepository.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado para este usuário');
    return this.lgpdService.createRequest({
      userId,
      tenantId: passageiro.tenantId,
      requestType: LgpdRequestType.ACESSO,
      description: 'Solicitação de acesso aos dados via "Meu Perfil" (app passageiro)',
      ip,
    });
  }
}
