import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';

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
    await this.auditLogsRepository.save(this.auditLogsRepository.create(params));
  }

  async findAll(filters?: {
    tenantId?: string;
    resource?: string;
    resourceId?: string;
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
