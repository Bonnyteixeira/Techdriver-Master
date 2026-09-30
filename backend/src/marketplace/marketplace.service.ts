import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MarketplacePartner, PartnerCategory, PartnerStatus } from './entities/marketplace-partner.entity';
import { CreatePartnerDto } from './dto/create-partner.dto';
import { UpdatePartnerDto } from './dto/update-partner.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class MarketplaceService {
  constructor(
    @InjectRepository(MarketplacePartner)
    private readonly partnerRepo: Repository<MarketplacePartner>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(
    tenantId?: string,
    category?: PartnerCategory,
    status?: PartnerStatus,
    cidade?: string,
    estado?: string,
    page = 1,
    limit = 20,
  ) {
    const qb = this.partnerRepo
      .createQueryBuilder('p')
      .where('p.deleted_at IS NULL');

    if (tenantId) qb.andWhere('p.tenant_id = :tenantId', { tenantId });
    if (category) qb.andWhere('p.category = :category', { category });
    if (status)   qb.andWhere('p.status = :status', { status });
    if (cidade)   qb.andWhere('p.cidade = :cidade', { cidade });
    if (estado)   qb.andWhere('p.estado = :estado', { estado });

    const total = await qb.getCount();
    const data  = await qb
      .orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Fechamento pra produção (2026-09-22) — tenantId agora aceita `undefined`
  // (Matriz, sem escopo de tenant) além de uma string real (franquia,
  // travada no próprio tenant). Só `undefined` omite o filtro de tenant — e o
  // filtro é omitido explicitamente, porque no TypeORM 1.x um `undefined`
  // dentro de `where` lança erro (500). `null` continua indo para o `where` e
  // falha fechado (nunca vira escopo de rede por engano).
  async findOne(id: string, tenantId: string | undefined): Promise<MarketplacePartner> {
    const partner = await this.partnerRepo.findOne({ where: tenantId === undefined ? { id } : { id, tenantId } });
    if (!partner) throw new NotFoundException('Parceiro não encontrado');
    return partner;
  }

  async create(tenantId: string, userId: string, dto: CreatePartnerDto): Promise<MarketplacePartner> {
    // GATE 9 — CNPJ normalizado (só dígitos) + unicidade por franquia.
    const cnpj = dto.cnpj ? dto.cnpj.replace(/\D/g, '') || dto.cnpj : dto.cnpj;
    let partner: MarketplacePartner;
    try {
      partner = await this.partnerRepo.save(this.partnerRepo.create({ ...dto, cnpj, tenantId }));
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') throw new ConflictException('Já existe um parceiro com este CNPJ nesta franquia.');
      throw e;
    }

    void this.auditLogsService.log({
      tenantId,
      userId,
      action: 'MARKETPLACE_PARTNER_CREATED',
      resource: 'marketplace_partners',
      resourceId: partner.id,
    });

    return partner;
  }

  async update(id: string, tenantId: string | undefined, userId: string, dto: UpdatePartnerDto): Promise<MarketplacePartner> {
    const atual = await this.findOne(id, tenantId);
    const patch = { ...dto };
    if (typeof patch.cnpj === 'string' && patch.cnpj) patch.cnpj = patch.cnpj.replace(/\D/g, '') || patch.cnpj;
    try {
      await this.partnerRepo.update(id, patch);
    } catch (e) {
      if ((e as { code?: string })?.code === '23505') throw new ConflictException('Já existe um parceiro com este CNPJ nesta franquia.');
      throw e;
    }

    // tenantId real do recurso (nunca undefined) — mais preciso pra auditoria
    // que o escopo do chamador, que é undefined quando é a Matriz agindo.
    void this.auditLogsService.log({
      tenantId: atual.tenantId,
      userId,
      action: 'MARKETPLACE_PARTNER_UPDATED',
      resource: 'marketplace_partners',
      resourceId: id,
    });

    return this.findOne(id, tenantId);
  }

  async activate(id: string, tenantId: string | undefined, userId: string): Promise<MarketplacePartner> {
    return this.update(id, tenantId, userId, { status: PartnerStatus.ATIVO });
  }

  async suspend(id: string, tenantId: string | undefined, userId: string): Promise<MarketplacePartner> {
    return this.update(id, tenantId, userId, { status: PartnerStatus.SUSPENSO });
  }

  async remove(id: string, tenantId: string | undefined, userId: string): Promise<void> {
    const atual = await this.findOne(id, tenantId);

    void this.auditLogsService.log({
      tenantId: atual.tenantId,
      userId,
      action: 'MARKETPLACE_PARTNER_REMOVED',
      resource: 'marketplace_partners',
      resourceId: id,
    });

    await this.partnerRepo.softDelete(id);
  }
}
