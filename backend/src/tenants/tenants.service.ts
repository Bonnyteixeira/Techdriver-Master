import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantStatus, TenantType } from './entities/tenant.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { UsersService } from '../users/users.service';

// Exportada (não só método privado) pra ser reaproveitada por MasterService
// no onboarding transacional de franquia (P6) sem duplicar a lógica de slug.
export function generateTenantSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class TenantsService {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantsRepository: Repository<Tenant>,
    private readonly siemService: SiemService,
    private readonly usersService: UsersService,
  ) {}

  // RN (doc/BUSINESS_RULES.md §4 — "uma cidade = uma franquia"): antes desta
  // checagem, nada no serviço nem no banco impedia cadastrar duas franquias
  // na mesma cidade. Escopo deliberado a `tenantType = FRANQUIA` — unidade
  // própria e White Label não competem pelo mesmo território de franquia.
  // Comparação case-insensitive (sem normalizar acento — mesmo nível de
  // normalização já usado no resto do projeto, ver generateSlug). Backup real
  // contra corrida de concorrência: índice único parcial no banco (mesmo
  // par de colunas, mesmo escopo), que vira ConflictException no catch do 23505.
  private async assertCidadeUnica(
    city: string | null | undefined,
    state: string | null | undefined,
    tenantType: TenantType | undefined,
    excludeId?: string,
  ): Promise<void> {
    if (tenantType !== TenantType.FRANQUIA) return;
    if (!city || !state) return;
    const q = this.tenantsRepository
      .createQueryBuilder('tenant')
      .where('tenant.tenant_type = :franquia', { franquia: TenantType.FRANQUIA })
      .andWhere('tenant.deleted_at IS NULL')
      .andWhere('LOWER(tenant.city) = LOWER(:city)', { city })
      .andWhere('LOWER(tenant.state) = LOWER(:state)', { state });
    if (excludeId) q.andWhere('tenant.id != :excludeId', { excludeId });
    const existing = await q.getOne();
    if (existing) {
      throw new ConflictException(`Já existe uma franquia operando em ${city}/${state} — a plataforma permite apenas uma franquia por cidade.`);
    }
  }

  private generateSlug(name: string): string {
    return generateTenantSlug(name);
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
    if (dto.document) {
      const cnpjExistente = await this.tenantsRepository.findOne({ where: { document: dto.document } });
      if (cnpjExistente) throw new ConflictException('Já existe uma operação cadastrada com este CNPJ/documento.');
    }
    await this.assertCidadeUnica(dto.city, dto.state, dto.tenantType);
    const tenant = this.tenantsRepository.create({ ...dto, slug });
    try {
      return await this.tenantsRepository.save(tenant);
    } catch (err: any) {
      if (err.code === '23505' && err.constraint === 'idx_tenants_uma_cidade_uma_franquia') {
        throw new ConflictException(`Já existe uma franquia operando em ${dto.city}/${dto.state} — a plataforma permite apenas uma franquia por cidade.`);
      }
      if (err.code === '23505' && err.constraint === 'idx_tenants_cnpj_unico') {
        throw new ConflictException('Já existe uma operação cadastrada com este CNPJ/documento.');
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateTenantDto): Promise<Tenant> {
    const atual = await this.findOne(id);
    const cityFinal = dto.city ?? atual.city;
    const stateFinal = dto.state ?? atual.state;
    const tipoFinal = dto.tenantType ?? atual.tenantType;
    await this.assertCidadeUnica(cityFinal, stateFinal, tipoFinal, id);
    try {
      await this.tenantsRepository.update(id, dto);
    } catch (err: any) {
      if (err.code === '23505' && err.constraint === 'idx_tenants_uma_cidade_uma_franquia') {
        throw new ConflictException(`Já existe uma franquia operando em ${cityFinal}/${stateFinal} — a plataforma permite apenas uma franquia por cidade.`);
      }
      throw err;
    }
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
    // P5 (hardening): sem isso, um usuário já logado da franquia continuava
    // renovando a sessão via refresh token indefinidamente — "suspender" era
    // cosmético pra quem já estava dentro.
    await this.usersService.invalidateRefreshTokensByTenant(id);
    void this.siemService.emit({ tenantId: id, action: SiemAction.TENANT_SUSPENDED, metadata: { reason } });
    return this.findOne(id);
  }

  async block(id: string, reason: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantsRepository.update(id, { status: TenantStatus.BLOQUEADO, suspensionReason: reason });
    await this.usersService.invalidateRefreshTokensByTenant(id);
    void this.siemService.emit({ tenantId: id, action: SiemAction.TENANT_BLOCKED, metadata: { reason } });
    return this.findOne(id);
  }
}
