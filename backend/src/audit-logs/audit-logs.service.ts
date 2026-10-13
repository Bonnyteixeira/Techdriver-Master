import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { contextoRls } from '../common/rls/rls-context';

export interface AuditLogParams {
  tenantId?: string;
  userId?: string;
  action: string;
  resource?: string;
  resourceId?: string;
  ip?: string;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogsRepository: Repository<AuditLog>,
  ) {}

  async log(params: AuditLogParams): Promise<void> {
    // RLS Fase B: num request de papel de franquia, a política do banco só aceita
    // linha do tenant do próprio usuário (WITH CHECK). Um log sem tenant explícito
    // pertence ao tenant de quem agiu — sem isto o INSERT seria recusado.
    const tenantId = params.tenantId ?? contextoRls()?.tenantId ?? undefined;
    await this.auditLogsRepository.save(this.auditLogsRepository.create({ ...params, tenantId: tenantId || undefined }));
  }

  // GATE 6 (F-05) — revalida a cadeia de hash SHA-256 da trilha de auditoria
  // ponta a ponta no Postgres (função audit_logs_verify_chain, migration
  // 1700000122000). Qualquer UPDATE/DELETE já é bloqueado por trigger; este
  // método é a prova positiva para auditoria externa / job de CI.
  async verifyChain(): Promise<{ ok: boolean; checked: number; firstBadSeq: number | null }> {
    const [row] = await this.auditLogsRepository.query('SELECT * FROM audit_logs_verify_chain()');
    return {
      ok: row?.ok === true || row?.ok === 't',
      checked: Number(row?.checked ?? 0),
      firstBadSeq: row?.first_bad_seq == null ? null : Number(row.first_bad_seq),
    };
  }

  async findAll(filters?: {
    tenantId?: string;
    resource?: string;
    resourceId?: string;
    /** Uma ou mais ações (ex.: BRANDING_UPDATED) — usado pelo histórico da Minha Marca. */
    actions?: string[];
    userId?: string;
    from?: Date;
    to?: Date;
    page?: number;
    limit?: number;
  }) {
    const page = filters?.page ?? 1;
    const limit = filters?.limit ?? 50;
    const query = this.auditLogsRepository.createQueryBuilder('log');
    if (filters?.tenantId) query.andWhere('log.tenant_id = :tenantId', { tenantId: filters.tenantId });
    if (filters?.resource) query.andWhere('log.resource = :resource', { resource: filters.resource });
    if (filters?.resourceId) query.andWhere('log.resource_id = :resourceId', { resourceId: filters.resourceId });
    if (filters?.actions?.length) query.andWhere('log.action IN (:...actions)', { actions: filters.actions });
    if (filters?.userId) query.andWhere('log.user_id = :userId', { userId: filters.userId });
    if (filters?.from) query.andWhere('log.created_at >= :from', { from: filters.from });
    if (filters?.to) query.andWhere('log.created_at <= :to', { to: filters.to });
    const total = await query.getCount();
    const data = await query
      .orderBy('log.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }
}
