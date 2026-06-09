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

  async findAll(tenantId?: string, page = 1, limit = 50) {
    const query = this.auditLogsRepository.createQueryBuilder('log');
    if (tenantId) query.where('log.tenant_id = :tenantId', { tenantId });
    const total = await query.getCount();
    const data = await query
      .orderBy('log.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }
}
