import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Motorista, MotoristaSatus, MotoristaOnlineStatus } from './entities/motorista.entity';
import { CreateMotoristaDto } from './dto/create-motorista.dto';
import { UpdateMotoristaDto } from './dto/update-motorista.dto';
import { EmailService } from '../email/email.service';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

const DEFAULT_ENABLED_CATEGORIES: Record<string, boolean> = { moto: false, economico: true, executivo: false, suv: false, taxi: false };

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

// P7 (hardening — certificação nacional): achado CRÍTICO real por teste de
// isolamento multi-tenant contra a API viva — findAll/getStats não recebiam
// requester nem escopavam por tenant, então `tenantId` na query string era
// 100% controlado pelo cliente (um TENANT_ADMIN via GET /motoristas
// conseguia listar motoristas de qualquer outra franquia). findOne já usava
// esse mesmo padrão corretamente — só faltava aplicar em findAll/getStats.
export function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return MASTER_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

@Injectable()
export class MotoristasService {
  constructor(
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    private readonly emailService: EmailService,
    private readonly lgpdService: LgpdService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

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
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('m.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // requester opcional: usado internamente por update/activate/suspend/etc. sem
  // requester (a checagem já é feita por eles logo depois, sobre o mesmo registro) —
  // só o GET /motoristas/:id público passa requester aqui.
  async findOne(id: string, requester?: RequestingUser): Promise<Motorista> {
    const motorista = await this.motoristasRepository.findOne({ where: { id } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    if (requester) assertTenantAccess(motorista.tenantId, requester);
    return motorista;
  }

  async create(dto: CreateMotoristaDto): Promise<Motorista> {
    const existingEmail = await this.motoristasRepository.findOne({ where: { email: dto.email } });
    if (existingEmail) throw new ConflictException('E-mail já cadastrado');

    const existingCpf = await this.motoristasRepository.findOne({ where: { cpf: dto.cpf } });
    if (existingCpf) throw new ConflictException('CPF já cadastrado');

    const motorista = this.motoristasRepository.create(dto);
    const saved = await this.motoristasRepository.save(motorista);
    // RN-LGPD-001: registrar consentimento no momento do cadastro
    void this.lgpdService.recordConsent({ userId: saved.id, tenantId: saved.tenantId, termVersion: '1.0' });
    void this.auditLogsService.log({ tenantId: saved.tenantId, action: 'CADASTRO', resource: 'motorista', resourceId: saved.id, metadata: { descricao: `Motorista ${saved.name} cadastrado` } });
    return saved;
  }

  async update(id: string, dto: UpdateMotoristaDto, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, dto);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'ALTERACAO_CADASTRAL', resource: 'motorista', resourceId: id, metadata: { descricao: `Cadastro de ${atual.name} atualizado` } });
    return this.findOne(id);
  }

  async softDelete(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.softDelete(id);
  }

  async activate(id: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.ATIVO, suspensionReason: null });
    return this.findOne(id);
  }

  async suspend(id: string, reason: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.SUSPENSO, suspensionReason: reason });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'SUSPENSAO', resource: 'motorista', resourceId: id, metadata: { descricao: `${atual.name} suspenso: ${reason}` } });
    return this.findOne(id);
  }

  async block(id: string, reason: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.BLOQUEADO, suspensionReason: reason });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'BLOQUEIO', resource: 'motorista', resourceId: id, metadata: { descricao: `${atual.name} bloqueado: ${reason}` } });
    return this.findOne(id);
  }

  async approve(id: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { status: MotoristaSatus.ATIVO });
    const motorista = await this.findOne(id);
    void this.emailService.motoristaAprovado(motorista.email, motorista.name);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'APROVACAO', resource: 'motorista', resourceId: id, metadata: { descricao: `${atual.name} aprovado` } });
    return motorista;
  }

  async setOnlineStatus(id: string, onlineStatus: MotoristaOnlineStatus, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
    await this.motoristasRepository.update(id, { onlineStatus });
    return this.findOne(id);
  }

  async addDocument(id: string, documentType: string, documentUrl: string, requester: RequestingUser): Promise<Motorista> {
    const atual = await this.findOne(id);
    assertTenantAccess(atual.tenantId, requester);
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

  async listActivities(tenantId: string | null, motoristaId?: string, page = 1, limit = 50) {
    const { data, meta } = await this.auditLogsService.findAll({ tenantId: tenantId ?? undefined, resource: 'motorista', resourceId: motoristaId, page, limit });
    const ids = [...new Set(data.map((l) => l.resourceId).filter((v): v is string => !!v))];
    const motoristas = await Promise.all(ids.map((mid) => this.findOne(mid).catch(() => null)));
    const nomes = new Map(motoristas.filter(Boolean).map((m) => [m!.id, m!.name]));
    const atividades = data.map((log) => ({
      id: log.id,
      motoristaId: log.resourceId ?? '',
      motoristaNome: nomes.get(log.resourceId ?? '') ?? '—',
      tipo: log.action,
      descricao: (log.metadata as { descricao?: string } | null)?.descricao ?? log.action,
      data: log.createdAt,
    }));
    return { data: atividades, meta };
  }

  async getStats(tenantId?: string) {
    const query = this.motoristasRepository
      .createQueryBuilder('m')
      .where('m.deleted_at IS NULL');

    if (tenantId) query.andWhere('m.tenant_id = :tenantId', { tenantId });

    const [total, ativos, pendentes, suspensos] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.ATIVO }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.PENDENTE }).getCount(),
      query.clone().andWhere('m.status = :s', { s: MotoristaSatus.SUSPENSO }).getCount(),
    ]);

    return { total, ativos, pendentes, suspensos };
  }
}
