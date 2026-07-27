import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantStatus } from './entities/tenant.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';

@Injectable()
export class TenantsService {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantsRepository: Repository<Tenant>,
    private readonly siemService: SiemService,
  ) {}

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  async findAll(status?: TenantStatus, page = 1, limit = 20) {
    const query = this.tenantsRepository.createQueryBuilder('tenant').where('tenant.deleted_at IS NULL');
    if (status) query.andWhere('tenant.status = :status', { status });
    const total = await query.getCount();
    const data = await query.skip((page - 1) * limit).take(limit).orderBy('tenant.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Lookup em lote (não lança se algum id não existir) — usado por módulos que
  // resolvem nome de franquia por referência em vez de denormalizar a coluna
  // (ex.: Mapa de Calor, mesmo padrão de CitiesService.findByIds).
  async findByIds(ids: string[]): Promise<Tenant[]> {
    if (ids.length === 0) return [];
    return this.tenantsRepository.createQueryBuilder('tenant').where('tenant.id IN (:...ids)', { ids: [...new Set(ids)] }).getMany();
  }

  async findOne(id: string): Promise<Tenant> {
    const tenant = await this.tenantsRepository.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException('Operação não encontrada');
    return tenant;
  }

  async findBySlug(slug: string): Promise<Tenant> {
    const tenant = await this.tenantsRepository.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException('Operação não encontrada');
    return tenant;
  }

  async create(dto: CreateTenantDto): Promise<Tenant> {
    const slug = this.generateSlug(dto.name);
    const existing = await this.tenantsRepository.findOne({ where: { slug } });
    if (existing) throw new ConflictException('Já existe uma operação com este nome');
    const tenant = this.tenantsRepository.create({ ...dto, slug });
    return this.tenantsRepository.save(tenant);
  }

  async update(id: string, dto: UpdateTenantDto): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, dto);
    return this.findOne(id);
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.tenantsRepository.softDelete(id);
  }

  async activate(id: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, { status: TenantStatus.ATIVO, suspensionReason: null });
    return this.findOne(id);
  }

  async suspend(id: string, reason: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, { status: TenantStatus.SUSPENSO, suspensionReason: reason });
    void this.siemService.emit({ tenantId: id, action: SiemAction.TENANT_SUSPENDED, metadata: { reason } });
    return this.findOne(id);
  }

  async block(id: string, reason: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, { status: TenantStatus.BLOQUEADO, suspensionReason: reason });
    void this.siemService.emit({ tenantId: id, action: SiemAction.TENANT_BLOCKED, metadata: { reason } });
    return this.findOne(id);
  }
}
