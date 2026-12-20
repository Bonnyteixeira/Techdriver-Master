import { Injectable, NotFoundException, ConflictException, ForbiddenException, BadRequestException, Optional } from '@nestjs/common';
import { DiariaElegibilidadeService, DIARIA_PENDENTE_CODE } from '../billing-plans/diaria-elegibilidade.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { createHash, randomInt } from 'crypto';
import { Motorista, MotoristaSatus, MotoristaOnlineStatus, MotoristaOrigem } from './entities/motorista.entity';
import { DriverServiceOption } from './entities/driver-service-option.entity';
import { DriverOnlineSession } from './entities/driver-online-session.entity';
import { DriverDocument, DriverDocumentStatus } from './entities/driver-document.entity';
import { DriverDocumentType } from './entities/driver-document-type.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { DriverBillingPlan } from '../billing-plans/entities/driver-billing-plan.entity';
import { TenantsService } from '../tenants/tenants.service';
import { CreateMotoristaDto } from './dto/create-motorista.dto';
import { UpdateMotoristaDto } from './dto/update-motorista.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
// DTOs de troca de telefone/e-mail — genéricos por design (mesmo padrão já
// usado pelos DTOs de SOS, que vivem num arquivo só e são importados tanto
// pelo controller do motorista quanto do passageiro): não fazia sentido
// duplicar o mesmo shape (newPhone/newEmail/code) num segundo arquivo.
import { RequestPhoneChangeDto, RequestEmailChangeDto, ConfirmOtpDto } from '../passageiros/dto/change-contact.dto';
import { EmailService } from '../email/email.service';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { CredenciaisAcessoApp, prontidaoParaApp, provisionarContaApp, redefinirSenhaTemporariaApp } from '../users/acesso-app.util';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { cadastroPainelIncompleto } from './motorista-cadastro.util';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { stripDataUriPrefix, detectImageMime } from '../common/utils/image-upload.util';
import {
  CATALOGO_ATIVIDADES, GRUPOS_ATIVIDADE, GRUPOS_FORA_DO_PADRAO, GrupoAtividade, RECURSOS_ATIVIDADE_MOTORISTA, acoesDoGrupo, descreverAcao,
} from './atividades.catalogo';

/** Filtros do Histórico de Atividades — tudo resolvido no banco, nunca no navegador. */
export interface FiltroAtividades {
  motoristaId?: string;
  grupo?: GrupoAtividade;
  busca?: string;
  de?: Date;
  ate?: Date;
  page?: number;
  limit?: number;
  /** Uso interno (app do motorista, sempre com motoristaId): ignora a janela de tempo. */
  todoPeriodo?: boolean;
  /** Uso interno: inclui o grupo ACESSOS no padrão. */
  incluirAcessos?: boolean;
}

/** Janela padrão do histórico: só o recente. Períodos maiores são escolhidos explicitamente. */
export const ATIVIDADES_JANELA_PADRAO_DIAS = 7;
export const ATIVIDADES_JANELA_MAX_DIAS = 366;
export const ATIVIDADES_LIMITE_MAX = 100;

const DEFAULT_ENABLED_CATEGORIES: Record<string, boolean> = { moto: false, economico: true, executivo: false, suv: false, taxi: false };

// Troca de telefone/e-mail (BR-PERFIL-004/005) — mesmos helpers de
// PassageirosService, duplicados aqui de propósito (não vale extrair um
// util só pra 3 funções de ~1 linha cada, usadas por só 2 chamadores).
const OTP_TTL_MS = 10 * 60 * 1000;

function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (MASTER_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a motorista de outro tenant');
  }
}

// Hardening M-05/M-11: quando quem chama é um DRIVER, além do tenant o recurso
// tem que ser o PRÓPRIO motorista (motorista.userId === JWT.sub). Sem isso,
// um motorista mexia no cadastro/status/documento de outro motorista da mesma
// franquia (IDOR confirmado ao vivo). Papéis administrativos seguem só a
// checagem de tenant acima.
function assertDriverOwnership(motorista: Motorista, requester: RequestingUser): void {
  if (requester.role !== Role.DRIVER) return;
  if (!requester.sub || motorista.userId !== requester.sub) {
    throw new ForbiddenException('Você só pode agir sobre o seu próprio cadastro de motorista');
  }
}

// Hardening M-02: campos que um PATCH /motoristas/:id administrativo pode
// alterar. tenantId NUNCA entra aqui (transferência de franquia é proibida);
// cpf/email entram mas passam por re-validação de unicidade/identidade em
// update(). status/balance/userId/*OtpHash já ficam de fora por não estarem
// no DTO — a whitelist é a segunda barreira, defense-in-depth.
const CAMPOS_MUTAVEIS_ADMIN = new Set([
  'name', 'email', 'phone', 'cpf', 'birthDate',
  'cnhNumber', 'cnhCategory', 'cnhExpiry',
  'pixKey', 'pixKeyType',
  'address', 'city', 'state', 'zipCode',
  'profilePhotoUrl', 'cnhFrontUrl', 'cnhBackUrl', 'addressProofUrl',
]);

// Hardening M-20: campos internos de OTP/pendências que nunca devem trafegar
// numa resposta de API (não são consumidos por nenhum cliente).
const CAMPOS_INTERNOS = ['phoneOtpHash', 'emailOtpHash', 'phoneOtpExpiresAt', 'emailOtpExpiresAt', 'pendingPhone', 'pendingEmail'] as const;

function mascararConta(valor?: string | null): string | null {
  if (!valor) return valor ?? null;
  const limpo = String(valor).replace(/\s/g, '');
  return limpo.length <= 4 ? '••••' : `••••${limpo.slice(-4)}`;
}

export function toSafeMotorista<T extends Partial<Motorista>>(motorista: T): T {
  const safe = { ...motorista } as Record<string, unknown>;
  for (const campo of CAMPOS_INTERNOS) delete safe[campo];
  if ('account' in safe) safe.account = mascararConta(safe.account as string | null);
  return safe as T;
}

// P7 (hardening — certificação nacional): achado CRÍTICO real por teste de
// isolamento multi-tenant contra a API viva — findAll/getStats não recebiam
// requester nem escopavam por tenant, então `tenantId` na query string era
// 100% controlado pelo cliente (um TENANT_ADMIN via GET /motoristas
// conseguia listar motoristas de qualquer outra franquia). findOne já usava
// esse mesmo padrão corretamente — só faltava aplicar em findAll/getStats.
export function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  // TD-M03 (Remediação Go-Live): fail-CLOSED — papel de franquia sem tenant
  // vinculado recebe 403 em vez de "escopo de rede".
  return resolveTenantScope(requester, tenantId, { adminRoles: MASTER_ROLES });
}

@Injectable()
export class MotoristasService {
  constructor(
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    @InjectRepository(DriverServiceOption)
    private readonly driverServiceOptionRepository: Repository<DriverServiceOption>,
    @InjectRepository(CustomService)
    private readonly customServiceRepository: Repository<CustomService>,
    @InjectRepository(DriverOnlineSession)
    private readonly onlineSessionRepository: Repository<DriverOnlineSession>,
    @InjectRepository(DriverBillingPlan)
    private readonly billingPlanRepository: Repository<DriverBillingPlan>,
    @InjectRepository(DriverDocument)
    private readonly driverDocumentRepository: Repository<DriverDocument>,
    @InjectRepository(DriverDocumentType)
    private readonly driverDocumentTypeRepository: Repository<DriverDocumentType>,
    @InjectRepository(Veiculo)
    private readonly veiculoRepository: Repository<Veiculo>,
    private readonly emailService: EmailService,
    private readonly lgpdService: LgpdService,
    private readonly auditLogsService: AuditLogsService,
    private readonly notificationsService: NotificationsService,
    private readonly usersService: UsersService,
    private readonly tenantsService: TenantsService,
    @Optional() private readonly diariaElegibilidade?: DiariaElegibilidadeService,
    @Optional() private readonly tenantReadiness?: TenantReadinessService,
  ) {}

  // Motoristas cadastrados pelo admin antes do autocadastro existir não têm
  // `userId` (nenhuma conta de login vinculada) — não há pra onde mandar uma
  // notificação in-app. Silencioso de propósito: a ação principal (aprovar/
  // suspender/etc.) não deve falhar só porque o aviso não pôde ser entregue.
  private notify(motorista: Motorista, title: string, body: string, referenceType: string): void {
    if (!motorista.userId) return;
    // PUSH-05 (RN-070): aprovado/reprovado/suspenso/bloqueado chegava só
    // in-app — com o app fechado o motorista não ficava sabendo.
    void this.notificationsService.notifyWithPush(motorista.userId, motorista.tenantId, title, body, motorista.id, referenceType).catch(() => undefined);
  }

  // requester opcional: chamadores internos (ex.: AdminController) que já
  // pré-escopam o tenantId sozinhos passam undefined aqui — mesmo padrão de
  // findOne logo abaixo. O GET /motoristas público SEMPRE passa requester.
  async findAll(requester: RequestingUser | undefined, tenantIdParam?: string, status?: MotoristaSatus, page = 1, limit = 20) {
    const tenantId = requester ? scopedTenantId(requester, tenantIdParam) : tenantIdParam;
    const query = this.motoristasRepository
      .createQueryBuilder('m')
      .where('m.deleted_at IS NULL');

    if (tenantId) query.andWhere('m.tenant_id = :tenantId', { tenantId });
    if (status) query.andWhere('m.status = :status', { status });

    const total = await query.getCount();
    const rows = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('m.created_at', 'DESC')
      .getMany();

    return { data: rows.map(toSafeMotorista), meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // requester opcional: usado internamente por update/activate/suspend/etc. sem
  // requester (a checagem já é feita por eles logo depois, sobre o mesmo registro) —
  // só o GET /motoristas/:id público passa requester aqui.
  async findOne(id: string, requester?: RequestingUser): Promise<Motorista> {
    const motorista = await this.motoristasRepository.findOne({ where: { id } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    if (requester) assertTenantAccess(motorista.tenantId, requester);
    // M-20: nunca devolve hash/pendências de OTP nem número de conta completo.
    // Só afeta a leitura por id (consumida pelo Painel Master); os fluxos
    // internos que precisam desses campos (OTP) leem o repositório direto.
    return toSafeMotorista(motorista);
  }

  // Perfil mínimo do próprio motorista logado (resolvido por userId, mesmo
  // padrão de CorridasService.getOfertaPendente) — só o suficiente pro app
  // montar POST /tracking/location ({driverId, tenantId}) sozinho, sem
  // precisar de nenhuma corrida existir antes.
  async getMe(userId: string): Promise<{ id: string; tenantId: string; name: string; status: MotoristaSatus; onlineStatus: MotoristaOnlineStatus; profilePhotoUrl: string | null }> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    // profilePhotoUrl é a selfie enviada no próprio autocadastro (gravada como
    // data URI base64 por DriverRegistrationService) — é a foto que o app
    // mostra no avatar do menu do motorista.
    return {
      id: motorista.id,
      tenantId: motorista.tenantId,
      name: motorista.name,
      status: motorista.status,
      // P0-16 — o app inicializa o toggle Online/Offline a partir DESTE valor
      // (antes o store nascia com isOnline=true, sem perguntar ao servidor).
      onlineStatus: (motorista.onlineStatus as MotoristaOnlineStatus) ?? MotoristaOnlineStatus.OFFLINE,
      profilePhotoUrl: motorista.profilePhotoUrl ?? null,
    };
  }

  // P0-16 / TELA-05 (DRIVER_ACCOUNT_STATUS) — situação da conta do motorista
  // logado: só ATIVO entra no modo operacional (RN-037). Para os demais
  // status devolve o motivo gravado pela franquia (suspensionReason) e as
  // pendências reais (mesmas regras de assertDriverEligibility), pro app
  // mostrar "o que falta" em vez de cair na Home com o botão Online.
  async getAccountStatus(userId: string): Promise<{
    motoristaId: string; status: MotoristaSatus; operacional: boolean; cadastroIncompleto: boolean; onlineStatus: MotoristaOnlineStatus;
    motivo: string | null; pendencias: string[];
    documentos: Array<{ tipoDocumentoId: string; nome: string; obrigatorio: boolean; status: DriverDocumentStatus | 'NAO_ENVIADO'; motivoReprovacao: string | null }>;
    veiculoAtivo: boolean;
  }> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');

    const tipos = await this.driverDocumentTypeRepository.find({ where: { tenantId: motorista.tenantId, ativo: true } });
    const docs = await this.driverDocumentRepository.find({ where: { motoristaId: motorista.id } });
    // Último envio de cada tipo vale (reenvio substitui o anterior).
    const porTipo = new Map<string, (typeof docs)[number]>();
    for (const d of docs) {
      const atual = porTipo.get(d.tipoDocumentoId);
      if (!atual || new Date((d as any).createdAt ?? 0) >= new Date((atual as any).createdAt ?? 0)) porTipo.set(d.tipoDocumentoId, d);
    }
    const documentos = tipos.map((t) => {
      const d = porTipo.get(t.id);
      return {
        tipoDocumentoId: t.id, nome: t.nome, obrigatorio: !!t.obrigatorio,
        status: (d?.status ?? 'NAO_ENVIADO') as DriverDocumentStatus | 'NAO_ENVIADO',
        motivoReprovacao: d?.motivoReprovacao ?? null,
      };
    });
    const veiculoAtivo = (await this.veiculoRepository.count({ where: { motoristaId: motorista.id, status: VeiculoStatus.ATIVO } })) > 0;

    const pendencias: string[] = [];
    if (!motorista.cnhNumber || !String(motorista.cnhNumber).trim()) pendencias.push('CNH não informada');
    if (motorista.cnhExpiry && new Date(motorista.cnhExpiry) < new Date()) pendencias.push('CNH vencida');
    for (const d of documentos) {
      if (!d.obrigatorio || d.status === DriverDocumentStatus.APROVADO) continue;
      if (d.status === DriverDocumentStatus.REPROVADO) {
        pendencias.push(d.motivoReprovacao ? `${d.nome}: reprovado — ${d.motivoReprovacao} (reenvie)` : `${d.nome}: reprovado (reenvie)`);
      } else if (d.status === 'NAO_ENVIADO') pendencias.push(`${d.nome}: não enviado`);
      else pendencias.push(`${d.nome}: em análise`);
    }
    if (!veiculoAtivo) {
      // Motorista cadastrado pelo painel nasce sem veículo — a mensagem de
      // "aguardando liberação" só faz sentido quando há veículo enviado.
      const temVeiculo = (await this.veiculoRepository.count({ where: { motoristaId: motorista.id } })) > 0;
      pendencias.push(temVeiculo
        ? 'Veículo aguardando liberação pela franquia'
        : cadastroPainelIncompleto(motorista)
          ? 'Nenhum veículo cadastrado — informe o seu veículo ao completar o cadastro'
          : 'Nenhum veículo cadastrado — fale com a franquia para cadastrar o seu veículo');
    }

    const operacional = motorista.status === MotoristaSatus.ATIVO;
    // Cadastro feito pelo painel e ainda não completado no app: o app abre o
    // "Completar cadastro" (wizard pré-preenchido) antes de qualquer coisa.
    const cadastroIncompleto = cadastroPainelIncompleto(motorista);
    if (cadastroIncompleto) pendencias.unshift('Complete o seu cadastro pelo app (dados, veículo, conta de recebimento, contrato e modalidade)');
    return {
      motoristaId: motorista.id,
      status: motorista.status,
      operacional,
      cadastroIncompleto,
      onlineStatus: (motorista.onlineStatus as MotoristaOnlineStatus) ?? MotoristaOnlineStatus.OFFLINE,
      motivo: operacional ? null : (motorista.suspensionReason ?? null),
      pendencias: operacional ? [] : pendencias,
      documentos,
      veiculoAtivo,
    };
  }

  // P0-16 / RN-037 — motorista que deixa de ser ATIVO sai do ar na hora:
  // onlineStatus OFFLINE no servidor (o despacho filtra por ele — contrato
  // com COMP-F4-01) e a sessão online aberta é fechada.
  private async forcarOffline(motorista: Motorista): Promise<void> {
    if (!this.ESTADOS_ONLINE.has(motorista.onlineStatus as MotoristaOnlineStatus)) return;
    await this.syncOnlineSession(motorista, MotoristaOnlineStatus.OFFLINE);
    await this.motoristasRepository.update(motorista.id, { onlineStatus: MotoristaOnlineStatus.OFFLINE });
  }

  // RN-071: documento obrigatório vencido tira o motorista ATIVO de operação
  // (status DOCUMENTACAO_PENDENTE + OFFLINE). UPDATE condicional: só quem
  // ainda está ATIVO muda; devolve se mudou.
  async suspenderPorDocumentoVencido(motorista: Motorista, motivo: string): Promise<boolean> {
    const r = await this.motoristasRepository.update({ id: motorista.id, status: MotoristaSatus.ATIVO }, { status: MotoristaSatus.DOCUMENTACAO_PENDENTE, suspensionReason: motivo });
    if (!r.affected) return false;
    await this.forcarOffline(motorista);
    return true;
  }

  // "Editar Perfil" (app motorista) — BR-PROF-001: perfil completo, carregado
  // do cadastro já existente (wizard), nunca de um cadastro paralelo. CPF e
  // birthDate voltam junto (somente leitura na tela, BR-PROF-003/004) —
  // "categoriaAtual"/"modalidade" resolvidos a partir dos mesmos campos já
  // usados por getEnabledCategories/DriverBillingPlan, não duplicam nada.
  async getMyProfile(userId: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');

    const plano = motorista.billingPlanId
      // T-01 — escopo de tenant também na leitura do plano do próprio motorista.
      ? await this.billingPlanRepository.findOne({ where: { id: motorista.billingPlanId, tenantId: motorista.tenantId } })
      : null;

    const categoriasAtivas = Object.entries(motorista.enabledCategories ?? DEFAULT_ENABLED_CATEGORIES)
      .filter(([, ativo]) => ativo)
      .map(([nome]) => nome);

    return {
      id: motorista.id,
      name: motorista.name,
      cpf: motorista.cpf,
      birthDate: motorista.birthDate,
      sexo: motorista.sexo,
      estadoCivil: motorista.estadoCivil,
      nacionalidade: motorista.nacionalidade,
      phone: motorista.phone,
      phoneSecondary: motorista.phoneSecondary,
      email: motorista.email,
      zipCode: motorista.zipCode,
      address: motorista.address,
      addressNumber: motorista.addressNumber,
      addressComplement: motorista.addressComplement,
      neighborhood: motorista.neighborhood,
      city: motorista.city,
      state: motorista.state,
      profilePhotoUrl: motorista.profilePhotoUrl,
      photoUpdatedAt: motorista.photoUpdatedAt,
      categoriasAtivas,
      modalidade: plano?.name ?? null,
      status: motorista.status,
      rating: motorista.rating,
      totalRides: motorista.totalRides,
      createdAt: motorista.createdAt,
    };
  }

  // BR-PROF-002/003/004/007/009: nunca aceita cpf/birthDate/status/telefone
  // principal/e-mail (fora do UpdateMyProfileDto por design — telefone/
  // e-mail exigem OTP, ver requestPhoneChange/requestEmailChange abaixo; o
  // resto é o mesmo motivo de sempre). Sincroniza name com `users` também
  // (BR-PROF-009) — é `users.name`, não `motoristas.name`, que aparece no
  // resto do sistema autenticado por esse userId.
  async updateMyProfile(userId: string, dto: UpdateMyProfileDto, ip?: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');

    await this.motoristasRepository.update(motorista.id, dto);

    if (dto.name) {
      await this.usersService.update(userId, { name: dto.name });
    }

    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'PERFIL_ATUALIZADO', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} atualizou o próprio perfil`, campos: Object.keys(dto) }, ip,
    });

    return this.getMyProfile(userId);
  }

  // BR-PROF-005: atualiza em UMA coluna só (profilePhotoUrl) que já é a
  // fonte única lida em todo o resto do sistema (menu, corridas, avaliações,
  // Painel Master) — "propagar" é automático, não existe cópia da foto em
  // mais nenhum lugar pra sincronizar à parte.
  async updateMyPhoto(userId: string, photoBase64: string, ip?: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');

    const buffer = Buffer.from(stripDataUriPrefix(photoBase64), 'base64');
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
      throw new BadRequestException('Envie uma imagem (JPEG ou PNG) — PDF não é aceito para foto de perfil.');
    }
    const mime = detectImageMime(buffer);
    const photoUpdatedAt = new Date();
    await this.motoristasRepository.update(motorista.id, {
      profilePhotoUrl: `data:${mime};base64,${stripDataUriPrefix(photoBase64)}`,
      photoUpdatedAt,
    });
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'FOTO_PERFIL_ATUALIZADA', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} atualizou a foto de perfil`, tamanhoBytes: buffer.length }, ip,
    });
    return { profilePhotoUrl: `data:${mime};base64,${stripDataUriPrefix(photoBase64)}`, photoUpdatedAt, sizeBytes: buffer.length };
  }

  async deleteMyPhoto(userId: string, ip?: string): Promise<void> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    await this.motoristasRepository.update(motorista.id, { profilePhotoUrl: null as any, photoUpdatedAt: null });
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'FOTO_PERFIL_REMOVIDA', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} removeu a foto de perfil` }, ip,
    });
  }

  // Tela "Informações do Veículo" (app mobile) — histórico de aprovações do
  // PRÓPRIO motorista (documentos enviados/aprovados/reprovados, troca de
  // categoria etc.), reaproveitando o mesmo audit trail de listActivities
  // sem expor o filtro por tenantId livre (sempre o do motorista logado).
  async listMinhasAtividades(userId: string, page = 1, limit = 50) {
    const motorista = await this.getMe(userId);
    // Histórico do próprio motorista: sem janela de tempo (índice por resource_id)
    // e com todos os grupos — mesmo conteúdo que o app sempre mostrou.
    const r = await this.listActivities(motorista.tenantId, { motoristaId: motorista.id, page, limit, todoPeriodo: true, incluirAcessos: true });
    // O app não recebe a identidade de quem operou o painel (nome/cargo do
    // funcionário) nem o resumo por grupo da tela do painel — só o evento.
    return {
      data: r.data.map((a) => ({ ...a, ator: { tipo: a.ator.tipo, nome: a.ator.tipo === 'PAINEL' ? null : a.ator.nome, papel: null } })),
      meta: r.meta,
    };
  }

  // Hardening M-01: o tenant do novo motorista vem do JWT, nunca do corpo.
  // Papéis Matriz (MASTER_ROLES) podem cadastrar para um tenant escolhido
  // (dto.tenantId); papéis franquia (TENANT_ADMIN/MANAGER) ficam travados no
  // próprio tenant do JWT — dto.tenantId é ignorado. O tenant resolvido é
  // sempre validado (existe → senão 400). Antes: um TENANT_ADMIN da franquia A
  // criava motorista na franquia B só mandando {tenantId: B} (confirmado ao vivo).
  async create(dto: CreateMotoristaDto, requester: RequestingUser): Promise<Motorista & { acessoApp: CredenciaisAcessoApp }> {
    const isMatriz = MASTER_ROLES.includes(requester.role);
    const tenantId = isMatriz ? (dto.tenantId ?? requester.tenantId ?? null) : (requester.tenantId ?? null);
    if (!tenantId) {
      throw new BadRequestException('Tenant de destino não pôde ser determinado para o cadastro do motorista');
    }
    const tenantAlvo = await this.tenantsService.findOne(tenantId).catch(() => null);
    if (!tenantAlvo) throw new BadRequestException('Operação (tenant) inválida para o cadastro do motorista');

    const email = dto.email.trim();
    const existingEmail = await this.motoristasRepository.findOne({ where: { email } });
    if (existingEmail) throw new ConflictException('E-mail já cadastrado');

    const existingCpf = await this.motoristasRepository.findOne({ where: { cpf: dto.cpf } });
    if (existingCpf) throw new ConflictException('CPF já cadastrado');

    // Cadastro manual pelo painel já nasce com LOGIN DO APP: conta DRIVER +
    // senha temporária com troca obrigatória no 1º acesso (ver
    // users/acesso-app.util.ts). Conta e motorista na MESMA transação — nunca
    // sobra conta sem motorista nem motorista sem login.
    const { saved, conta } = await this.motoristasRepository.manager.transaction(async (manager) => {
      const conta = await provisionarContaApp(manager, {
        tenantId, name: dto.name, email, phone: dto.phone, perfil: Role.DRIVER,
      });
      if (conta.contaExistente && await manager.getRepository(Motorista).findOne({ where: { userId: conta.user.id } })) {
        throw new ConflictException('Esta conta já tem perfil de motorista');
      }
      // F0-04 — cadastro feito pelo painel (admin da franquia/Matriz).
      // Nasce PENDENTE: completa dados/documentos pelo app e a franquia
      // aprova (assertDriverEligibility continua sendo o porteiro de ATIVO).
      const saved = await manager.getRepository(Motorista).save(
        manager.getRepository(Motorista).create({ ...dto, email, tenantId, userId: conta.user.id, origem: MotoristaOrigem.PAINEL }),
      );
      return { saved, conta };
    });

    const emailEnviado = await this.enviarCredenciaisApp(email, saved.name, conta.senhaTemporaria);
    // RN-LGPD-001: registrar consentimento no momento do cadastro
    void this.lgpdService.recordConsent({ userId: saved.id, tenantId: saved.tenantId, termVersion: '1.0' });
    void this.auditLogsService.log({ tenantId: saved.tenantId, userId: requester.sub, action: 'CADASTRO', resource: 'motorista', resourceId: saved.id, metadata: { descricao: `Motorista ${saved.name} cadastrado`, acessoApp: conta.contaExistente ? 'CONTA_EXISTENTE_VINCULADA' : 'LOGIN_TEMPORARIO_GERADO' } });
    return {
      ...toSafeMotorista(saved),
      acessoApp: {
        login: email, senhaTemporaria: conta.senhaTemporaria, contaExistente: conta.contaExistente, emailEnviado,
        ...(await prontidaoParaApp(this.tenantReadiness, tenantId, Role.DRIVER)),
      },
    };
  }

  // Painel → "Gerar nova senha de acesso ao app". Motorista antigo do painel
  // (sem userId) ganha a conta agora; quem já tem conta recebe nova senha
  // temporária e volta a ter a troca obrigatória no próximo login.
  async gerarAcessoApp(id: string, requester: RequestingUser): Promise<CredenciaisAcessoApp> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    const email = String(atual.email ?? '').trim();
    if (!email) throw new BadRequestException('Cadastre o e-mail do motorista antes de gerar o acesso ao app');

    const { senha, contaExistente } = await this.motoristasRepository.manager.transaction(async (manager) => {
      if (atual.userId) {
        return { senha: await redefinirSenhaTemporariaApp(manager, atual.userId), contaExistente: false };
      }
      const conta = await provisionarContaApp(manager, { tenantId: atual.tenantId, name: atual.name, email, phone: atual.phone, perfil: Role.DRIVER });
      await manager.getRepository(Motorista).update(id, { userId: conta.user.id });
      return { senha: conta.senhaTemporaria, contaExistente: conta.contaExistente };
    });

    const emailEnviado = await this.enviarCredenciaisApp(email, atual.name, senha);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'ACESSO_APP_GERADO', resource: 'motorista', resourceId: id, metadata: { descricao: `Acesso ao app de ${atual.name} ${atual.userId ? 'redefinido (nova senha temporária)' : 'criado'}` } });
    return { login: email, senhaTemporaria: senha, contaExistente, emailEnviado, ...(await prontidaoParaApp(this.tenantReadiness, atual.tenantId, Role.DRIVER)) };
  }

  private async enviarCredenciaisApp(email: string, nome: string, senha: string | null): Promise<boolean> {
    if (!senha || !this.emailService.emailEnabled) return false;
    try {
      await this.emailService.credenciaisApp(email, nome, 'MOTORISTA', email, senha);
      return true;
    } catch {
      return false;
    }
  }

  // Hardening M-02: nunca aplica o dto cru. tenantId é ignorado (transferência
  // de franquia via PATCH é proibida — antes um TENANT_ADMIN movia motorista
  // pra outra franquia só mandando {tenantId}, confirmado ao vivo). Só campos
  // da whitelist passam; cpf/email trocados re-validam unicidade (contra
  // motoristas E users) antes de gravar.
  async update(id: string, dto: UpdateMotoristaDto, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);

    const patch: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(dto)) {
      if (valor === undefined) continue;
      if (!CAMPOS_MUTAVEIS_ADMIN.has(chave)) continue; // tenantId/status/etc. caem aqui
      patch[chave] = valor;
    }

    if (typeof patch.email === 'string' && patch.email !== atual.email) {
      const emailEmUso = await this.motoristasRepository.findOne({ where: { email: patch.email } });
      if (emailEmUso && emailEmUso.id !== id) throw new ConflictException('E-mail já cadastrado');
      const userEmailEmUso = await this.usersService.findByEmail(patch.email);
      if (userEmailEmUso && userEmailEmUso.id !== atual.userId) throw new ConflictException('E-mail já cadastrado');
    }
    if (typeof patch.cpf === 'string' && patch.cpf !== atual.cpf) {
      const cpfEmUso = await this.motoristasRepository.findOne({ where: { cpf: patch.cpf } });
      if (cpfEmUso && cpfEmUso.id !== id) throw new ConflictException('CPF já cadastrado');
    }

    if (Object.keys(patch).length > 0) {
      await this.motoristasRepository.update(id, patch as any);
      // Mantém users.email/name em sincronia (login usa users.*, não motoristas.*)
      if (atual.userId && (typeof patch.email === 'string' || typeof patch.name === 'string')) {
        const sync: { email?: string; name?: string } = {};
        if (typeof patch.email === 'string') sync.email = patch.email;
        if (typeof patch.name === 'string') sync.name = patch.name;
        await this.usersService.update(atual.userId, sync);
      }
    }

    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'ALTERACAO_CADASTRAL', resource: 'motorista', resourceId: id, metadata: { descricao: `Cadastro de ${atual.name} atualizado`, campos: Object.keys(patch) } });
    return this.findOne(id);
  }

  async softDelete(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.softDelete(id);
  }

  // ─── Máquina de estados de transição para ATIVO (M-06/M-07/M-10) ──────────
  // Um único ponto por onde `approve()` e `activate()` passam. Regras:
  //  • BLOQUEADO só sai por papel Matriz (o bloqueio é MASTER/SUPER-only —
  //    antes um TENANT_ADMIN desfazia via activate(), confirmado ao vivo).
  //  • REPROVADO não vai direto pra ATIVO — exige reabrir a análise primeiro
  //    (iniciarAnalise → aprovar), nunca "des-reprovar" num clique.
  //  • Todo caminho pra ATIVO passa pelo porteiro de elegibilidade
  //    (assertDriverEligibility): CNH válida + documentos obrigatórios
  //    aprovados + ≥1 veículo ATIVO. Idempotente quando já ATIVO.
  private async transitionToAtivo(id: string, requester: RequestingUser, contexto: 'APROVACAO' | 'ATIVACAO'): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);

    if (atual.status === MotoristaSatus.ATIVO) return atual; // idempotente

    if (atual.status === MotoristaSatus.BLOQUEADO && !MASTER_ROLES.includes(requester.role)) {
      throw new ForbiddenException('Somente a Matriz pode remover o bloqueio de um motorista');
    }
    if (atual.status === MotoristaSatus.REPROVADO) {
      throw new BadRequestException('Cadastro reprovado exige nova análise — reabra a análise (iniciar-analise) antes de aprovar');
    }

    await this.assertDriverEligibility(atual);

    await this.motoristasRepository.update(id, { status: MotoristaSatus.ATIVO, suspensionReason: null });
    const motorista = await this.findOne(id);
    const action = contexto === 'APROVACAO' ? 'DRIVER_APPROVED' : 'DRIVER_ACTIVATED';
    void this.auditLogsService.log({
      tenantId: atual.tenantId, userId: requester.sub, action, resource: 'motorista', resourceId: id,
      metadata: { descricao: `${atual.name}: ${atual.status} → ATIVO`, statusAnterior: atual.status, statusNovo: MotoristaSatus.ATIVO },
    });
    return motorista;
  }

  // Porteiro de elegibilidade (M-07). Só deixa um motorista chegar em ATIVO se
  // ele estiver legalmente apto a rodar. Tenants sem tipos de documento
  // configurados não têm exigência documental (mesmo comportamento do
  // autocadastro). Lançado como BadRequestException com a lista do que falta.
  async assertDriverEligibility(motorista: Motorista): Promise<void> {
    const pendencias: string[] = [];

    if (!motorista.cnhNumber || !String(motorista.cnhNumber).trim()) {
      pendencias.push('CNH não informada');
    }
    if (motorista.cnhExpiry && new Date(motorista.cnhExpiry) < new Date()) {
      pendencias.push('CNH vencida');
    }

    const tiposObrigatorios = await this.driverDocumentTypeRepository.find({
      where: { tenantId: motorista.tenantId, ativo: true, obrigatorio: true },
    });
    if (tiposObrigatorios.length > 0) {
      const docs = await this.driverDocumentRepository.find({ where: { motoristaId: motorista.id } });
      const aprovadosPorTipo = new Set(
        docs.filter((d) => d.status === DriverDocumentStatus.APROVADO).map((d) => d.tipoDocumentoId),
      );
      const faltando = tiposObrigatorios.filter((t) => !aprovadosPorTipo.has(t.id));
      if (faltando.length > 0) {
        pendencias.push(`Documentos obrigatórios não aprovados: ${faltando.map((t) => t.nome).join(', ')}`);
      }
    }

    const veiculosAtivos = await this.veiculoRepository.count({
      where: { motoristaId: motorista.id, status: VeiculoStatus.ATIVO },
    });
    if (veiculosAtivos === 0) {
      pendencias.push('Nenhum veículo ativo vinculado (o veículo do autocadastro nasce INATIVO — ative-o após conferir CRLV/seguro/vistoria em Veículos)');
    }

    if (pendencias.length > 0) {
      throw new BadRequestException(`Motorista não está apto a ser ativado: ${pendencias.join('; ')}`);
    }
  }

  async activate(id: string, requester: RequestingUser): Promise<Motorista> {
    return this.transitionToAtivo(id, requester, 'ATIVACAO');
  }

  async suspend(id: string, reason: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.SUSPENSO, suspensionReason: reason });
    await this.forcarOffline(atual);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'SUSPENSAO', resource: 'motorista', resourceId: id, metadata: { descricao: `${atual.name} suspenso: ${reason}` } });
    const motorista = await this.findOne(id);
    this.notify(motorista, 'Cadastro suspenso', reason, 'motorista_status');
    return motorista;
  }

  async block(id: string, reason: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.BLOQUEADO, suspensionReason: reason });
    await this.forcarOffline(atual);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'BLOQUEIO', resource: 'motorista', resourceId: id, metadata: { descricao: `${atual.name} bloqueado: ${reason}` } });
    const motorista = await this.findOne(id);
    this.notify(motorista, 'Cadastro bloqueado', reason, 'motorista_status');
    return motorista;
  }

  async approve(id: string, requester: RequestingUser): Promise<Motorista> {
    const motorista = await this.transitionToAtivo(id, requester, 'APROVACAO');
    void this.emailService.motoristaAprovado(motorista.email, motorista.name);
    this.notify(motorista, 'Cadastro aprovado!', 'Parabéns — seu cadastro foi aprovado. Você já pode receber corridas.', 'motorista_status');
    return motorista;
  }

  // Franquia abre a tela de Análise de Cadastro de um motorista PENDENTE —
  // transição idempotente: se já passou de PENDENTE (reaberto depois, ou já
  // em EM_ANALISE), não faz nada, só devolve o estado atual.
  async iniciarAnalise(id: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    if (atual.status !== MotoristaSatus.PENDENTE) return atual;
    await this.motoristasRepository.update(id, { status: MotoristaSatus.EM_ANALISE });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'INICIO_ANALISE', resource: 'motorista', resourceId: id, metadata: { descricao: `Análise de cadastro de ${atual.name} iniciada` } });
    return this.findOne(id);
  }

  // Mensagem avulsa do operador pro motorista (aba Documentos/rodapé da tela
  // de Análise) — usa o mesmo canal in-app de `notify()`. Se o cadastro já
  // estava com pendência documental sinalizada (DOCUMENTACAO_PENDENTE), o
  // envio da mensagem é o que efetivamente coloca a bola do lado do
  // motorista: status vira AGUARDANDO_CORRECAO.
  async enviarMensagem(id: string, assunto: string, mensagem: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    if (!atual.userId) {
      throw new BadRequestException('Este motorista não possui conta de acesso vinculada (cadastro feito pelo admin antes do autocadastro existir) — não é possível entregar uma mensagem no app.');
    }
    void this.notificationsService.create(atual.userId, atual.tenantId, assunto, mensagem, undefined, id, 'motorista_mensagem');
    if (atual.status === MotoristaSatus.DOCUMENTACAO_PENDENTE) {
      await this.motoristasRepository.update(id, { status: MotoristaSatus.AGUARDANDO_CORRECAO });
    }
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'MENSAGEM_ENVIADA', resource: 'motorista', resourceId: id, metadata: { descricao: `Mensagem enviada a ${atual.name}: ${assunto}`, assunto, mensagem } });
    return this.findOne(id);
  }

  // Recusa o cadastro inteiro (distinto de reprovar um documento avulso) —
  // usado no rodapé fixo da tela de Análise quando o cadastro não deve
  // seguir de jeito nenhum (não é uma pendência corrigível).
  async reprovarCadastro(id: string, motivo: string, observacao: string | undefined, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    const motivoCompleto = observacao ? `${motivo} — ${observacao}` : motivo;
    await this.motoristasRepository.update(id, { status: MotoristaSatus.REPROVADO, suspensionReason: motivoCompleto });
    await this.forcarOffline(atual);
    const motorista = await this.findOne(id);
    this.notify(motorista, 'Cadastro reprovado', motivoCompleto, 'motorista_status');
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'REPROVACAO_CADASTRO', resource: 'motorista', resourceId: id, metadata: { descricao: `Cadastro de ${atual.name} reprovado: ${motivoCompleto}`, motivo, observacao } });
    return motorista;
  }

  // Rastreamento real de sessão Online/Offline — ver DriverOnlineSession.
  // ONLINE/BUSY contam como "disponível" pro card Tempo Online do Histórico;
  // só a transição pra OFFLINE fecha a sessão. ONLINE ⇄ BUSY não abre/fecha
  // nada (o motorista continua contando tempo).
  private readonly ESTADOS_ONLINE = new Set([MotoristaOnlineStatus.ONLINE, MotoristaOnlineStatus.BUSY]);

  private async syncOnlineSession(motorista: Motorista, novoStatus: MotoristaOnlineStatus): Promise<void> {
    const estavaOnline = this.ESTADOS_ONLINE.has(motorista.onlineStatus as MotoristaOnlineStatus);
    const ficaOnline = this.ESTADOS_ONLINE.has(novoStatus);
    if (!estavaOnline && ficaOnline) {
      await this.onlineSessionRepository.save(
        this.onlineSessionRepository.create({ tenantId: motorista.tenantId, motoristaId: motorista.id, iniciadoAt: new Date() }),
      );
    } else if (estavaOnline && !ficaOnline) {
      const aberta = await this.onlineSessionRepository.findOne({
        where: { motoristaId: motorista.id, finalizadoAt: IsNull() },
        order: { iniciadoAt: 'DESC' },
      });
      if (aberta) await this.onlineSessionRepository.update(aberta.id, { finalizadoAt: new Date() });
    }
  }

  async setOnlineStatus(id: string, onlineStatus: MotoristaOnlineStatus, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    assertDriverOwnership(atual, requester); // M-11 — DRIVER só altera o próprio status
    // M-11: motorista não-ATIVO não pode se colocar online/ocupado
    if (requester.role === Role.DRIVER
        && onlineStatus !== MotoristaOnlineStatus.OFFLINE
        && atual.status !== MotoristaSatus.ATIVO) {
      throw new ForbiddenException('Seu cadastro precisa estar ATIVO para ficar online');
    }
    // DIA-02 — modalidade por diária (DAILY_FEE/HYBRID) só fica ONLINE com a
    // diária de hoje paga (fuso do tenant). Recusa no servidor, não só no
    // app; o código DIARIA_PENDENTE leva o app ao CTA "Pagar diária via Pix".
    if (onlineStatus === MotoristaOnlineStatus.ONLINE && this.diariaElegibilidade
        && await this.diariaElegibilidade.exigeDiariaPendente(atual.tenantId, atual.id)) {
      throw new ForbiddenException({
        statusCode: 403, code: DIARIA_PENDENTE_CODE,
        message: 'Pague a diária de hoje para ficar online.',
      });
    }
    // RN-064 — limite de dívida (comissões de corridas em dinheiro): bloqueado
    // só volta a ficar online com o saldo da carteira de novo acima de −limite.
    if (onlineStatus !== MotoristaOnlineStatus.OFFLINE && atual.bloqueioDividaLimite != null) {
      const [carteira]: Array<{ balance: string }> = await this.motoristasRepository.manager.query(
        `SELECT balance FROM wallets WHERE owner_id = $1 AND tenant_id = $2 LIMIT 1`, [atual.id, atual.tenantId],
      );
      const saldo = Number(carteira?.balance ?? 0);
      const limite = Number(atual.bloqueioDividaLimite);
      if (saldo < -limite) {
        throw new ForbiddenException({
          statusCode: 403, code: 'DIVIDA_LIMITE',
          message: `Sua dívida com a operação (R$ ${(-saldo).toFixed(2).replace('.', ',')}) passou do limite de R$ ${limite.toFixed(2).replace('.', ',')}. Regularize para voltar a ficar online.`,
        });
      }
      await this.motoristasRepository.update(id, { bloqueioDividaLimite: null });
    }
    await this.syncOnlineSession(atual, onlineStatus);
    await this.motoristasRepository.update(id, { onlineStatus });
    return this.findOne(id);
  }

  // Menu do Motorista — Histórico (resumo financeiro). Soma em SQL o overlap
  // de cada sessão com [desde, ate] — sessão em aberto (finalizado_at NULL)
  // conta até `ate` (ou até agora, se `ate` também for omitido).
  async somaTempoOnline(motoristaId: string, desde?: Date, ate?: Date): Promise<number> {
    const de = desde ?? new Date(0);
    const ateResolvido = ate ?? new Date();
    const row = await this.onlineSessionRepository
      .createQueryBuilder('s')
      .where('s.motorista_id = :motoristaId', { motoristaId })
      .andWhere('s.iniciado_at < :ate', { ate: ateResolvido })
      .andWhere('COALESCE(s.finalizado_at, now()) > :desde', { desde: de })
      .select(
        "COALESCE(SUM(EXTRACT(EPOCH FROM (LEAST(COALESCE(s.finalizado_at, now()), :ate::timestamp) - GREATEST(s.iniciado_at, :desde::timestamp)))), 0)",
        'segundos',
      )
      .setParameters({ ate: ateResolvido, desde: de })
      .getRawOne<{ segundos: string }>();
    return Math.max(0, Math.round(Number(row?.segundos ?? 0) / 60));
  }

  async addDocument(id: string, documentType: string, documentUrl: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    assertDriverOwnership(atual, requester); // M-05 — DRIVER só envia documento pro próprio cadastro
    const fieldMap: Record<string, string> = {
      cnh_front: 'cnhFrontUrl',
      cnh_back: 'cnhBackUrl',
      address_proof: 'addressProofUrl',
      profile_photo: 'profilePhotoUrl',
    };
    const field = fieldMap[documentType];
    if (field) await this.motoristasRepository.update(id, { [field]: documentUrl } as any);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.EM_ANALISE });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'UPLOAD_DOCUMENTO', resource: 'motorista', resourceId: id, metadata: { descricao: `${atual.name} enviou ${documentType}` } });
    return this.findOne(id);
  }

  async getEnabledCategories(id: string): Promise<Record<string, boolean>> {
    const motorista = await this.findOne(id);
    return motorista.enabledCategories ?? { ...DEFAULT_ENABLED_CATEGORIES };
  }

  async updateEnabledCategories(id: string, patch: Record<string, boolean>, requester: RequestingUser): Promise<Record<string, boolean>> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    const atualizado = { ...(atual.enabledCategories ?? DEFAULT_ENABLED_CATEGORIES), ...patch };
    await this.motoristasRepository.update(id, { enabledCategories: atualizado });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'TROCA_CATEGORIA', resource: 'motorista', resourceId: id, metadata: { descricao: `Categorias habilitadas de ${atual.name} alteradas`, categorias: atualizado } });
    return atualizado;
  }

  // Histórico de Atividades (Painel → Motoristas). Fonte = audit log. Feito
  // para escala de rede (várias cidades × milhares de motoristas): janela de
  // tempo obrigatória (padrão 7 dias, máx. 366), filtros e paginação no SQL,
  // nomes/cidade/autor resolvidos só para as linhas da página (antes eram 200
  // logs fixos + 1 findOne por motorista, filtrados no navegador).
  async listActivities(tenantId: string | null, filtros: FiltroAtividades = {}) {
    const limit = Math.min(Math.max(Math.trunc(filtros.limit ?? 25) || 25, 1), ATIVIDADES_LIMITE_MAX);
    const page = Math.max(Math.trunc(filtros.page ?? 1) || 1, 1);
    const ate = filtros.ate && !isNaN(filtros.ate.getTime()) ? filtros.ate : new Date();
    const de = filtros.de && !isNaN(filtros.de.getTime())
      ? filtros.de
      : new Date(ate.getTime() - ATIVIDADES_JANELA_PADRAO_DIAS * 86_400_000);
    if (de > ate) throw new BadRequestException('A data inicial precisa ser anterior à final.');
    if (!filtros.todoPeriodo && ate.getTime() - de.getTime() > ATIVIDADES_JANELA_MAX_DIAS * 86_400_000) {
      throw new BadRequestException(`O período máximo do histórico é de ${ATIVIDADES_JANELA_MAX_DIAS} dias.`);
    }
    if (filtros.grupo && !GRUPOS_ATIVIDADE.includes(filtros.grupo)) throw new BadRequestException('Grupo de atividade inválido.');

    // Condições comuns (sem o grupo) — reaproveitadas pelo resumo por grupo.
    // Os recursos vão literais (constantes do código) para o planner casar com
    // os índices parciais da migration 1700000297000.
    const recursos = RECURSOS_ATIVIDADE_MOTORISTA.map((r) => `'${r}'`).join(', ');
    const params: unknown[] = [de, ate];
    const semJanela = !!(filtros.todoPeriodo && filtros.motoristaId);
    const conds = [`log.resource IN (${recursos})`, semJanela ? '$1::timestamptz IS NOT NULL' : 'log.created_at >= $1', 'log.created_at <= $2'];
    if (tenantId) { params.push(tenantId); conds.push(`log.tenant_id = $${params.length}`); }
    if (filtros.motoristaId) { params.push(filtros.motoristaId); conds.push(`log.resource_id = $${params.length}`); }
    const busca = filtros.busca?.trim();
    if (busca) {
      params.push(`%${busca.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      const pBusca = `$${params.length}`;
      const escopo = tenantId ? ` AND bm.tenant_id = $3` : '';
      conds.push(`log.resource_id IN (SELECT bm.id::text FROM motoristas bm WHERE (bm.name ILIKE ${pBusca} OR bm.email ILIKE ${pBusca} OR bm.phone ILIKE ${pBusca})${escopo})`);
    }

    const condsPagina = [...conds];
    const paramsPagina = [...params];
    if (filtros.grupo === 'OUTROS') {
      paramsPagina.push(Object.keys(CATALOGO_ATIVIDADES));
      condsPagina.push(`log.action <> ALL($${paramsPagina.length}::text[])`);
    } else if (filtros.grupo) {
      paramsPagina.push(acoesDoGrupo(filtros.grupo));
      condsPagina.push(`log.action = ANY($${paramsPagina.length}::text[])`);
    } else if (!filtros.incluirAcessos) {
      paramsPagina.push(GRUPOS_FORA_DO_PADRAO.flatMap(acoesDoGrupo));
      condsPagina.push(`log.action <> ALL($${paramsPagina.length}::text[])`);
    }
    const where = condsPagina.join(' AND ');
    const manager = this.motoristasRepository.manager;

    paramsPagina.push(limit, (page - 1) * limit);
    const pLimit = `$${paramsPagina.length - 1}`;
    const pOffset = `$${paramsPagina.length}`;
    const [linhas, totalRows, porAcao] = await Promise.all([
      manager.query(
        `WITH pagina AS (
           SELECT log.id, log.action, log.resource_id, log.tenant_id, log.user_id, log.metadata, log.created_at
             FROM audit_logs log
            WHERE ${where}
            ORDER BY log.created_at DESC, log.id DESC
            LIMIT ${pLimit} OFFSET ${pOffset}
         )
         SELECT p.id, p.action, p.resource_id, p.tenant_id, p.user_id, p.created_at,
                p.metadata->>'descricao' AS descricao,
                COALESCE(p.metadata->>'motivo', p.metadata->>'motivoReprovacao') AS motivo,
                m.name AS motorista_nome, m.profile_photo_url AS motorista_foto, m.user_id AS motorista_user_id,
                t.name AS tenant_nome, t.city AS tenant_cidade, t.state AS tenant_uf,
                u.name AS ator_nome, u.role AS ator_papel
           FROM pagina p
           LEFT JOIN motoristas m
             ON m.id = CASE WHEN p.resource_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p.resource_id::uuid END
           LEFT JOIN tenants t ON t.id = p.tenant_id
           LEFT JOIN users u ON u.id = p.user_id
          ORDER BY p.created_at DESC, p.id DESC`,
        paramsPagina,
      ) as Promise<Array<Record<string, any>>>,
      manager.query(`SELECT count(*)::int AS total FROM audit_logs log WHERE ${where}`, paramsPagina.slice(0, -2)) as Promise<Array<{ total: number }>>,
      manager.query(
        `SELECT log.action, count(*)::int AS total FROM audit_logs log WHERE ${conds.join(' AND ')} GROUP BY log.action`,
        params,
      ) as Promise<Array<{ action: string; total: number }>>,
    ]);

    const porGrupo = Object.fromEntries(GRUPOS_ATIVIDADE.map((g) => [g, 0])) as Record<GrupoAtividade, number>;
    for (const r of porAcao) porGrupo[descreverAcao(r.action).grupo] += Number(r.total);
    const totalPadrao = GRUPOS_ATIVIDADE.filter((g) => !GRUPOS_FORA_DO_PADRAO.includes(g)).reduce((s, g) => s + porGrupo[g], 0);

    const total = Number(totalRows[0]?.total ?? 0);
    const data = linhas.map((r) => {
      const { rotulo, grupo } = descreverAcao(r.action);
      const ator = !r.user_id
        ? { tipo: 'SISTEMA' as const, nome: null, papel: null }
        : r.motorista_user_id && r.user_id === r.motorista_user_id
          ? { tipo: 'MOTORISTA' as const, nome: r.motorista_nome ?? null, papel: null }
          : { tipo: 'PAINEL' as const, nome: r.ator_nome ?? null, papel: r.ator_papel ?? null };
      return {
        id: r.id,
        data: r.created_at,
        motoristaId: r.resource_id ?? '',
        motoristaNome: r.motorista_nome ?? null,
        motoristaFoto: r.motorista_foto ?? null,
        tenantId: r.tenant_id ?? null,
        cidade: r.tenant_cidade ? `${r.tenant_cidade}${r.tenant_uf ? `/${r.tenant_uf}` : ''}` : (r.tenant_nome ?? null),
        tipo: r.action,
        rotulo,
        grupo,
        descricao: r.descricao ?? rotulo,
        motivo: r.motivo ?? null,
        ator,
      };
    });

    return {
      data,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), de: de.toISOString(), ate: ate.toISOString() },
      resumo: { porGrupo, totalPadrao },
    };
  }

  // GATE IA & INSIGHTS v2 (§1/§2/§11) — `documentacaoVencendo` e
  // `melhoresAvaliacoes` (Insights de Motoristas) eram computados no navegador
  // a partir de `GET /motoristas?limit=500` — uma franquia com mais de 500
  // motoristas cadastrados perderia CNHs vencendo e o próprio top-5 de
  // avaliação de quem ficasse fora da página. Agregado em SQL agora, sem cap.
  async getStats(tenantId?: string) {
    const query = this.motoristasRepository
      .createQueryBuilder('m')
      .where('m.deleted_at IS NULL');

    if (tenantId) query.andWhere('m.tenant_id = :tenantId', { tenantId });

    const [total, ativos, pendentes, suspensos, inativos] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.ATIVO }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.PENDENTE }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.SUSPENSO }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.INATIVO }).getCount(),
    ]);

    const [documentacaoVencendoRaw, melhoresAvaliacoesRaw] = await Promise.all([
      query.clone()
        .andWhere("m.cnh_expiry IS NOT NULL AND m.cnh_expiry <= (CURRENT_DATE + INTERVAL '90 days')")
        .select('m.name', 'nome')
        .addSelect('m.cnh_expiry', 'cnhExpiry')
        .orderBy('m.cnh_expiry', 'ASC')
        .limit(50)
        .getRawMany(),
      query.clone()
        .andWhere('m.rating > 0')
        .select('m.name', 'nome')
        .addSelect('m.rating', 'rating')
        .orderBy('m.rating', 'DESC')
        .limit(5)
        .getRawMany(),
    ]);

    return {
      total, ativos, pendentes, suspensos, inativos,
      documentacaoVencendo: documentacaoVencendoRaw.map((r) => ({
        nome: r.nome,
        detalhe: `CNH vence em ${new Date(r.cnhExpiry).toLocaleDateString('pt-BR')}`,
      })),
      melhoresAvaliacoes: melhoresAvaliacoesRaw.map((r) => ({ nome: r.nome, rating: Number(r.rating) })),
    };
  }

  // Tela de Análise de Cadastro / Visualizar Motorista (Painel Master) — mostra
  // os Serviços Personalizados que o motorista selecionou na Etapa 05 do
  // wizard mobile. Join manual (nenhuma relação TypeORM declarada nas
  // entities, mesmo padrão do resto do módulo) contra o catálogo real
  // (custom_services), nunca um catálogo fixo.
  async listServiceOptions(motoristaId: string, requester?: RequestingUser) {
    const motorista = await this.findOne(motoristaId, requester);
    const vinculos = await this.driverServiceOptionRepository.find({ where: { driverId: motorista.id, active: true } });
    if (vinculos.length === 0) return [];

    const servicos = await this.customServiceRepository.findBy({ id: In(vinculos.map((v) => v.serviceOptionId)) });
    const porId = new Map(servicos.map((s) => [s.id, s]));
    return vinculos
      .map((v) => porId.get(v.serviceOptionId))
      .filter((s): s is CustomService => !!s)
      .map((s) => ({ id: s.id, nome: s.nome, descricao: s.descricao, icone: s.icone, cor: s.cor }));
  }

  // ─── "Meu Perfil" — troca de telefone/e-mail (BR-PERFIL-004/005) ──────────
  // Espelha 1:1 PassageirosService.requestPhoneChange/confirmPhoneChange/
  // requestEmailChange/confirmEmailChange (achado de auditoria: motorista
  // tinha telefone/e-mail editáveis direto, sem a mesma proteção que o
  // passageiro ganhou nesta mesma leva). Sem infraestrutura de SMS na
  // plataforma: o código de confirmação vai por e-mail (EmailService/Resend,
  // mesmo motor do reset de senha). Pro telefone, o código vai ao e-mail JÁ
  // cadastrado (prova posse da conta logada); pro e-mail, ao e-mail NOVO
  // (prova posse do e-mail reivindicado). Nada é gravado na coluna
  // definitiva antes da confirmação.

  async requestPhoneChange(userId: string, dto: RequestPhoneChangeDto, ip?: string): Promise<{ sentTo: string }> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    if (!motorista.email) throw new BadRequestException('Cadastre um e-mail antes de trocar o telefone.');

    const codigo = generateOtp();
    await this.motoristasRepository.update(motorista.id, {
      pendingPhone: dto.newPhone,
      phoneOtpHash: hashOtp(codigo),
      phoneOtpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    });
    void this.emailService.otpVerificacao(motorista.email, motorista.name, codigo, 'trocar o telefone da sua conta');
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'TELEFONE_TROCA_SOLICITADA', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} solicitou troca de telefone` }, ip,
    });
    return { sentTo: motorista.email };
  }

  async confirmPhoneChange(userId: string, dto: ConfirmOtpDto, ip?: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    if (!motorista.pendingPhone || !motorista.phoneOtpHash || !motorista.phoneOtpExpiresAt) {
      throw new BadRequestException('Nenhuma troca de telefone pendente.');
    }
    if (motorista.phoneOtpExpiresAt < new Date()) {
      await this.motoristasRepository.update(motorista.id, { pendingPhone: null, phoneOtpHash: null, phoneOtpExpiresAt: null });
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }
    if (hashOtp(dto.code) !== motorista.phoneOtpHash) throw new BadRequestException('Código inválido.');

    await this.motoristasRepository.update(motorista.id, {
      phone: motorista.pendingPhone,
      pendingPhone: null, phoneOtpHash: null, phoneOtpExpiresAt: null,
    });
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'TELEFONE_ATUALIZADO', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} confirmou troca de telefone` }, ip,
    });
    return this.getMyProfile(userId);
  }

  async requestEmailChange(userId: string, dto: RequestEmailChangeDto, ip?: string): Promise<{ sentTo: string }> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    if (dto.newEmail === motorista.email) throw new BadRequestException('Este já é o seu e-mail atual.');

    const emailEmUso = await this.motoristasRepository.findOne({ where: { email: dto.newEmail } });
    if (emailEmUso) throw new ConflictException('E-mail já cadastrado');
    const userEmailEmUso = await this.usersService.findByEmail(dto.newEmail);
    if (userEmailEmUso) throw new ConflictException('E-mail já cadastrado');

    const codigo = generateOtp();
    await this.motoristasRepository.update(motorista.id, {
      pendingEmail: dto.newEmail,
      emailOtpHash: hashOtp(codigo),
      emailOtpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    });
    void this.emailService.otpVerificacao(dto.newEmail, motorista.name, codigo, 'confirmar este e-mail como o novo e-mail da sua conta');
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'EMAIL_TROCA_SOLICITADA', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} solicitou troca de e-mail` }, ip,
    });
    return { sentTo: dto.newEmail };
  }

  async confirmEmailChange(userId: string, dto: ConfirmOtpDto, ip?: string) {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado para este usuário');
    if (!motorista.pendingEmail || !motorista.emailOtpHash || !motorista.emailOtpExpiresAt) {
      throw new BadRequestException('Nenhuma troca de e-mail pendente.');
    }
    if (motorista.emailOtpExpiresAt < new Date()) {
      await this.motoristasRepository.update(motorista.id, { pendingEmail: null, emailOtpHash: null, emailOtpExpiresAt: null });
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }
    if (hashOtp(dto.code) !== motorista.emailOtpHash) throw new BadRequestException('Código inválido.');

    const novoEmail = motorista.pendingEmail;
    await this.motoristasRepository.update(motorista.id, {
      email: novoEmail,
      pendingEmail: null, emailOtpHash: null, emailOtpExpiresAt: null,
    });
    // Sincroniza com `users` — login usa users.email, não motoristas.email
    // (mesmo motivo já documentado em updateMyProfile acima).
    await this.usersService.update(userId, { email: novoEmail });
    void this.auditLogsService.log({
      tenantId: motorista.tenantId, userId, action: 'EMAIL_ATUALIZADO', resource: 'motorista', resourceId: motorista.id,
      metadata: { descricao: `${motorista.name} confirmou troca de e-mail` }, ip,
    });
    return this.getMyProfile(userId);
  }
}
