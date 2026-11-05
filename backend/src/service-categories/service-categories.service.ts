import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ServiceCategory, ServiceType } from './entities/service-category.entity';
import { CreateServiceCategoryDto } from './dto/create-service-category.dto';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CategoryPricingEngine, CategoryFareResult } from '../pricing-engine/category-pricing.engine';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

export interface CategoryDependencies {
  corridas: number;
  veiculos: number;
  tarifasDinamicas: number;
  regrasOperacionais: number;
  total: number;
}

// Governança TechDriver: a Matriz (MASTER/SUPER) pode configurar as categorias
// de QUALQUER franquia — informando o tenant alvo. O franqueado (TENANT_ADMIN/
// MANAGER) só opera as do PRÓPRIO tenant e nunca escolhe o tenant pelo corpo
// da requisição.
function resolveTenantAlvo(requester: RequestingUser, tenantIdInformado?: string | null): string {
  if (MASTER_ROLES.includes(requester.role)) {
    const alvo = tenantIdInformado ?? requester.tenantId ?? undefined;
    if (!alvo) {
      throw new BadRequestException(
        'Selecione a franquia na barra "Visualização da Rede" antes de criar a categoria — categorias e preços são configuração de cada unidade, não da rede.',
      );
    }
    return alvo;
  }
  if (!requester.tenantId) throw new ForbiddenException('Usuário sem tenant não pode configurar categorias.');
  return requester.tenantId;
}

function assertTenantAccess(recursoTenantId: string | null | undefined, requester: RequestingUser): void {
  if (MASTER_ROLES.includes(requester.role)) return;
  if (!recursoTenantId || recursoTenantId !== requester.tenantId) {
    throw new ForbiddenException('Acesso negado a categoria de outra franquia');
  }
}

// Campos que de fato pertencem à categoria — barreira extra sobre o
// ValidationPipe (o `tenantId` e metadados nunca entram por update).
const CAMPOS_AUDITAVEIS: (keyof ServiceCategory)[] = [
  'name', 'description', 'serviceType', 'vehicleType',
  'baseFare', 'pricePerKm', 'pricePerMinute', 'minimumFare',
  'includedDistanceKm', 'includedTimeMinutes',
  'iconUrl', 'imageUrl', 'mainImageUrl', 'primaryColor', 'secondaryColor',
  'toleranceMinutes', 'waitFeePerMinute', 'maxWaitMinutes',
  'cancellationFee', 'freeCancellationMinutes',
  'allowsIntercity', 'allowsInterstate', 'requiresManualApproval',
  'active', 'allowsScheduling', 'maxWeightKg',
  'maxPassengers', 'maxLuggage', 'allowsPets',
];

@Injectable()
export class ServiceCategoriesService {
  constructor(
    @InjectRepository(ServiceCategory)
    private readonly repo: Repository<ServiceCategory>,
    private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService,
    private readonly pricingEngine: CategoryPricingEngine,
  ) {}

  // ─── Leitura ──────────────────────────────────────────────────────────────

  async findAll(tenantId?: string, activeOnly = false, archivedOnly = false): Promise<ServiceCategory[]> {
    if (archivedOnly) {
      // CAT-02 — só as arquivadas (soft-deleted), pra a aba "Arquivadas" do painel.
      const qb = this.repo.createQueryBuilder('c').withDeleted().where('c.deleted_at IS NOT NULL');
      if (tenantId) qb.andWhere('c.tenant_id = :tenantId', { tenantId });
      return qb.orderBy('c.name', 'ASC').getMany();
    }
    const where: Record<string, unknown> = {};
    if (tenantId) where.tenantId = tenantId;
    if (activeOnly) where.active = true;
    // @DeleteDateColumn: soft-deleted já ficam de fora automaticamente.
    return this.repo.find({ where, order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<ServiceCategory> {
    const cat = await this.repo.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoria de serviço não encontrada');
    return cat;
  }

  async findOneScoped(id: string, requester: RequestingUser): Promise<ServiceCategory> {
    const cat = await this.findOne(id);
    assertTenantAccess(cat.tenantId, requester);
    return cat;
  }

  async findByType(serviceType: ServiceType, tenantId?: string): Promise<ServiceCategory[]> {
    const where: Record<string, unknown> = { serviceType, active: true };
    if (tenantId) where.tenantId = tenantId;
    return this.repo.find({ where });
  }

  // ─── Dependências (CAT-02) ────────────────────────────────────────────────

  async contarDependencias(id: string): Promise<CategoryDependencies> {
    const [corridas, veiculos, dfr, opr] = await Promise.all([
      this.dataSource.query('SELECT COUNT(*)::int AS c FROM corridas WHERE categoria_id = $1', [id]),
      this.dataSource.query('SELECT COUNT(*)::int AS c FROM veiculos WHERE service_category_id = $1', [id]),
      this.dataSource.query(
        'SELECT COUNT(*)::int AS c FROM dynamic_fare_rules WHERE categorias_ids @> $1::jsonb',
        [JSON.stringify([id])],
      ),
      this.dataSource.query('SELECT COUNT(*)::int AS c FROM operational_rules WHERE categoria = $1', [id]),
    ]);
    const n = (r: Array<{ c: number }>) => Number(r[0]?.c ?? 0);
    const dep = {
      corridas: n(corridas),
      veiculos: n(veiculos),
      tarifasDinamicas: n(dfr),
      regrasOperacionais: n(opr),
    };
    return { ...dep, total: dep.corridas + dep.veiculos + dep.tarifasDinamicas + dep.regrasOperacionais };
  }

  // ─── Mutações ─────────────────────────────────────────────────────────────

  async create(dto: CreateServiceCategoryDto, requester?: RequestingUser): Promise<ServiceCategory> {
    // Sem requester = chamada interna/legada. Com requester (todo o fluxo HTTP)
    // o tenant vem da governança, nunca do `dto.tenantId` cru.
    const tenantId = requester ? resolveTenantAlvo(requester, dto.tenantId) : dto.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId é obrigatório para criar uma categoria');

    // CAT-10 — nome único entre categorias vivas do tenant (checagem amigável;
    // o índice único no banco é a garantia final).
    const jaExiste = await this.repo.findOne({ where: { tenantId, name: dto.name } });
    if (jaExiste) {
      throw new BadRequestException(`Já existe uma categoria "${dto.name}" nesta operação.`);
    }

    const { tenantId: _ignora, ...campos } = dto;
    const cat = await this.repo.save(this.repo.create({ ...campos, tenantId }));
    await this.audit(requester, 'SERVICE_CATEGORY_CREATED', cat, {
      criado: this.snapshot(cat),
    });
    return cat;
  }

  async update(id: string, dto: Partial<CreateServiceCategoryDto>, requester?: RequestingUser): Promise<ServiceCategory> {
    const atual = await this.findOne(id);
    if (requester) assertTenantAccess(atual.tenantId, requester);

    // `tenantId` nunca muda por update.
    const { tenantId: _ignora, ...campos } = dto;

    if (campos.name && campos.name !== atual.name) {
      const jaExiste = await this.repo.findOne({ where: { tenantId: atual.tenantId, name: campos.name } });
      if (jaExiste && jaExiste.id !== id) {
        throw new BadRequestException(`Já existe uma categoria "${campos.name}" nesta operação.`);
      }
    }

    await this.repo.update(id, campos as Partial<ServiceCategory>);
    const novo = await this.findOne(id);
    await this.audit(requester, 'SERVICE_CATEGORY_UPDATED', novo, {
      diff: this.diff(atual, novo),
    });
    return novo;
  }

  async toggleActive(id: string, requester?: RequestingUser): Promise<ServiceCategory> {
    const cat = await this.findOne(id);
    if (requester) assertTenantAccess(cat.tenantId, requester);
    const proximo = !cat.active;
    await this.repo.update(id, { active: proximo });
    const novo = await this.findOne(id);
    await this.audit(
      requester,
      proximo ? 'SERVICE_CATEGORY_ACTIVATED' : 'SERVICE_CATEGORY_DEACTIVATED',
      novo,
      { de: cat.active, para: proximo },
    );
    return novo;
  }

  // CAT-02 — NUNCA exclusão física. Sempre soft delete + active=false, com o
  // retrato das dependências gravado na auditoria pra reconstituir o impacto.
  async remove(id: string, requester?: RequestingUser): Promise<{ soft: true; dependencias: CategoryDependencies }> {
    const cat = await this.findOne(id);
    if (requester) assertTenantAccess(cat.tenantId, requester);

    const dependencias = await this.contarDependencias(id);
    await this.repo.update(id, { active: false });
    await this.repo.softDelete(id);

    await this.audit(requester, 'SERVICE_CATEGORY_SOFT_DELETED', cat, {
      dependencias,
      snapshot: this.snapshot(cat),
    });
    return { soft: true, dependencias };
  }

  async restore(id: string, requester?: RequestingUser): Promise<ServiceCategory> {
    const cat = await this.repo.findOne({ where: { id }, withDeleted: true });
    if (!cat) throw new NotFoundException('Categoria de serviço não encontrada');
    if (requester) assertTenantAccess(cat.tenantId, requester);
    if (!cat.deletedAt) throw new BadRequestException('Categoria não está excluída');

    // Reativar um nome que outra categoria viva já ocupa não pode acontecer.
    const conflito = await this.repo.findOne({ where: { tenantId: cat.tenantId, name: cat.name } });
    if (conflito && conflito.id !== id) {
      throw new BadRequestException(
        `Não é possível restaurar: já existe uma categoria "${cat.name}" ativa nesta operação.`,
      );
    }

    await this.repo.restore(id);
    const novo = await this.findOne(id);
    await this.audit(requester, 'SERVICE_CATEGORY_RESTORED', novo, { snapshot: this.snapshot(novo) });
    return novo;
  }

  // ─── Simulação (CAT-04 — motor único) ─────────────────────────────────────

  // Simula uma categoria JÁ PERSISTIDA (usada pelo painel na edição).
  async simularCategoria(
    id: string,
    km: number,
    minutos: number,
    serviceOptionIds: string[] | undefined,
    requester: RequestingUser,
  ): Promise<CategoryFareResult> {
    const categoria = await this.findOneScoped(id, requester);
    return this.pricingEngine.computeFare({
      tenantId: categoria.tenantId,
      distanceKm: km,
      timeMin: minutos,
      category: categoria,
      serviceOptionIds,
    });
  }

  // Simula uma categoria AINDA NÃO SALVA (usada pelo painel na criação e ao
  // editar valores antes de salvar) — mesmo motor, categoria em memória.
  async simularPayload(
    dto: Partial<CreateServiceCategoryDto>,
    km: number,
    minutos: number,
    serviceOptionIds: string[] | undefined,
    requester: RequestingUser,
  ): Promise<CategoryFareResult> {
    const tenantId = resolveTenantAlvo(requester, dto.tenantId);
    const categoriaEmMemoria = this.repo.create({ ...dto, tenantId }) as ServiceCategory;
    // sem id → o motor não aplica regras ESPECIFICAS por categoria (correto:
    // a categoria ainda não existe), mas aplica PricingRule + TODAS + serviços.
    categoriaEmMemoria.id = undefined as unknown as string;
    return this.pricingEngine.computeFare({
      tenantId,
      distanceKm: km,
      timeMin: minutos,
      category: categoriaEmMemoria,
      serviceOptionIds,
    });
  }

  // ─── Auditoria (CAT-02) ───────────────────────────────────────────────────

  private snapshot(cat: ServiceCategory): Record<string, unknown> {
    const rec = cat as unknown as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const campo of CAMPOS_AUDITAVEIS) out[campo] = rec[campo];
    return out;
  }

  private diff(antes: ServiceCategory, depois: ServiceCategory): Record<string, { de: unknown; para: unknown }> {
    const a = antes as unknown as Record<string, unknown>;
    const b = depois as unknown as Record<string, unknown>;
    const d: Record<string, { de: unknown; para: unknown }> = {};
    for (const campo of CAMPOS_AUDITAVEIS) {
      if (String(a[campo]) !== String(b[campo])) d[campo] = { de: a[campo] ?? null, para: b[campo] ?? null };
    }
    return d;
  }

  private async audit(
    requester: RequestingUser | undefined,
    action: string,
    cat: ServiceCategory,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    void this.auditLogsService.log({
      tenantId: cat.tenantId,
      userId: requester?.sub,
      action,
      resource: 'service_categories',
      resourceId: cat.id,
      metadata,
    });
  }
}
