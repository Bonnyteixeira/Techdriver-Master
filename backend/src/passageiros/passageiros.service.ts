import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Passageiro, PassageiroStatus } from './entities/passageiro.entity';
import { CreatePassageiroDto } from './dto/create-passageiro.dto';
import { UpdatePassageiroDto } from './dto/update-passageiro.dto';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  role: Role;
  tenantId?: string | null;
  sub?: string;
}

function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return MASTER_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

@Injectable()
export class PassageirosService {
  constructor(
    @InjectRepository(Passageiro)
    private readonly passageirosRepository: Repository<Passageiro>,
    private readonly lgpdService: LgpdService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(requester: RequestingUser, tenantIdParam?: string, status?: PassageiroStatus, page = 1, limit = 20) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.passageirosRepository
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) query.andWhere('p.tenant_id = :tenantId', { tenantId });
    if (status) query.andWhere('p.status = :status', { status });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('p.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // requester opcional: usado internamente por update/block/activate/softDelete sem
  // requester (a checagem de tenant já é feita por eles, mesmo padrão de HrService).
  async findOne(id: string, requester?: RequestingUser): Promise<Passageiro> {
    const passageiro = await this.passageirosRepository.findOne({ where: { id } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    if (requester && !MASTER_ROLES.includes(requester.role) && passageiro.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a passageiro de outro tenant');
    }
    return passageiro;
  }

  async create(dto: CreatePassageiroDto): Promise<Passageiro> {
    const existing = await this.passageirosRepository.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('E-mail já cadastrado');

    const referralCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const passageiro = this.passageirosRepository.create({ ...dto, referralCode });
    const saved = await this.passageirosRepository.save(passageiro);
    // RN-LGPD-001: registrar consentimento no momento do cadastro
    void this.lgpdService.recordConsent({ userId: saved.id, tenantId: saved.tenantId, termVersion: '1.0' });
    void this.auditLogsService.log({ tenantId: saved.tenantId, action: 'CADASTRO', resource: 'passageiro', resourceId: saved.id, metadata: { descricao: `Passageiro ${saved.name} cadastrado` } });
    return saved;
  }

  async update(id: string, dto: UpdatePassageiroDto, requester: RequestingUser): Promise<Passageiro> {
    const atual = await this.findOne(id, requester);
    await this.passageirosRepository.update(id, dto);
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'ALTERACAO_CADASTRAL', resource: 'passageiro', resourceId: id, metadata: { descricao: `Cadastro de ${atual.name} atualizado` } });
    return this.findOne(id);
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.passageirosRepository.softDelete(id);
  }

  async block(id: string, reason: string, requester: RequestingUser): Promise<Passageiro> {
    const atual = await this.findOne(id, requester);
    await this.passageirosRepository.update(id, { status: PassageiroStatus.BLOQUEADO, blockReason: reason });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'BLOQUEIO', resource: 'passageiro', resourceId: id, metadata: { descricao: `${atual.name} bloqueado: ${reason}` } });
    return this.findOne(id);
  }

  // Suspensão temporária — reaproveita PassageiroStatus.INATIVO (nunca era
  // setado por nenhum service até agora) em vez de criar um enum novo/migration;
  // `blockReason` guarda o motivo, mesmo campo usado por block().
  async suspend(id: string, reason: string, requester: RequestingUser): Promise<Passageiro> {
    const atual = await this.findOne(id, requester);
    await this.passageirosRepository.update(id, { status: PassageiroStatus.INATIVO, blockReason: reason });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'SUSPENSAO', resource: 'passageiro', resourceId: id, metadata: { descricao: `${atual.name} suspenso: ${reason}` } });
    return this.findOne(id);
  }

  async activate(id: string, requester: RequestingUser): Promise<Passageiro> {
    const atual = await this.findOne(id, requester);
    await this.passageirosRepository.update(id, { status: PassageiroStatus.ATIVO, blockReason: null });
    void this.auditLogsService.log({ tenantId: atual.tenantId, userId: requester.sub, action: 'APROVACAO', resource: 'passageiro', resourceId: id, metadata: { descricao: `${atual.name} aprovado/ativado` } });
    return this.findOne(id);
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

  async getStats(requester: RequestingUser, tenantIdParam?: string) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.passageirosRepository
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) query.andWhere('p.tenant_id = :tenantId', { tenantId });

    const [total, ativos, bloqueados, inativos] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.ATIVO }).getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.BLOQUEADO }).getCount(),
      query.clone().andWhere('p.status = :s', { s: PassageiroStatus.INATIVO }).getCount(),
    ]);

    return { total, ativos, bloqueados, inativos };
  }
}
