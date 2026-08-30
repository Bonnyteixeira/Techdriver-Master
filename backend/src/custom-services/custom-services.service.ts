import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CustomService, CustomServiceStatus } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { CreateCustomServiceDto, UpdateCustomServiceDto, CreateCustomServiceCategoryDto, UpdateCustomServiceCategoryDto } from './dto/custom-service.dto';
import { isCustomServiceCompativelComCategoria } from './custom-service-compatibility';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

// TD-A04 (Remediação Go-Live): leituras (list/listCategories/resumo) exigem
// requester e resolvem escopo fail-closed — antes um FRANCHISEE sem ?tenantId
// enxergava serviços e receita agregada (receitaTotal/Motoristas/Franquias/
// Matriz) de TODA a rede.
function scopeParaLeitura(requester: RequestingUser, tenantIdParam?: string | null): string | undefined {
  return resolveTenantScope(requester, tenantIdParam, { adminRoles: ADMIN_ROLES });
}

function resolveTenantForCreate(tenantId: string, requester: RequestingUser): string {
  assertTenantAccess(tenantId, requester);
  return tenantId;
}

export interface ResumoServicos {
  total: number;
  ativos: number;
  inativos: number;
  arquivados: number;
  receitaTotal: number;
  receitaMotoristas: number;
  receitaFranquias: number;
  receitaMatriz: number;
  corridasComServicos: number;
  taxaUtilizacao: number;
  maisUtilizado: string | null;
}

@Injectable()
export class CustomServicesService {
  constructor(
    @InjectRepository(CustomService)
    private readonly repo: Repository<CustomService>,

    @InjectRepository(CustomServiceCategory)
    private readonly categoryRepo: Repository<CustomServiceCategory>,

    private readonly auditLogsService: AuditLogsService,
  ) {}

  // ─── Categorias ───────────────────────────────────────────────────────────

  async listCategories(requester: RequestingUser, tenantId?: string): Promise<CustomServiceCategory[]> {
    const scope = scopeParaLeitura(requester, tenantId);
    const q = this.categoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (scope) q.where('c.tenant_id = :tenantId', { tenantId: scope });
    return q.getMany();
  }

  async createCategory(tenantId: string, dto: CreateCustomServiceCategoryDto, requester: RequestingUser): Promise<CustomServiceCategory> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    return this.categoryRepo.save(this.categoryRepo.create({ ...dto, tenantId }));
  }

  async updateCategory(id: string, dto: UpdateCustomServiceCategoryDto, requester: RequestingUser): Promise<CustomServiceCategory> {
    const cat = await this.categoryRepo.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(cat.tenantId, requester);
    await this.categoryRepo.update(id, dto);
    return { ...cat, ...dto };
  }

  async removeCategory(id: string, requester: RequestingUser): Promise<void> {
    const cat = await this.categoryRepo.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(cat.tenantId, requester);
    await this.categoryRepo.delete(id);
  }

  // ─── Serviços ─────────────────────────────────────────────────────────────

  async list(requester: RequestingUser, tenantId?: string): Promise<CustomService[]> {
    const scope = scopeParaLeitura(requester, tenantId);
    const q = this.repo.createQueryBuilder('s').orderBy('s.ordem', 'ASC');
    if (scope) q.where('s.tenant_id = :tenantId', { tenantId: scope });
    return q.getMany();
  }

  // Tela de Solicitar Corrida (app passageiro) — só o que o passageiro pode
  // de fato ver: ATIVO + disponibilidade PASSAGEIRO/AMBOS, escopado ao
  // tenant. Diferente de list() (admin, vê tudo inclusive INATIVO/ARQUIVADO)
  // — BR-RIDE-021/022/023: nada fixo na interface, tudo carregado daqui.
  // `categoriaId` (opcional, id de ServiceCategory): quando informado, além
  // dos serviços sem restrição de categoria só entram os compatíveis com ela.
  //
  // CAT-01: a compatibilidade vem de `config.compatibilidade.categoriasPermitidas`
  // (array de ServiceCategory.id) — NUNCA de `custom_services.categoria_id`,
  // que é só o agrupamento visual (custom_service_categories) e não tem
  // relação com categorias de corrida.
  async listAvailableForPassenger(tenantId: string, categoriaId?: string): Promise<CustomService[]> {
    const servicos = await this.repo.createQueryBuilder('s')
      .where('s.tenant_id = :tenantId', { tenantId })
      .andWhere('s.status = :status', { status: CustomServiceStatus.ATIVO })
      .andWhere('s.disponibilidade IN (:...disp)', { disp: ['PASSAGEIRO', 'AMBOS'] })
      .orderBy('s.ordem', 'ASC')
      .getMany();
    return servicos.filter((s) => isCustomServiceCompativelComCategoria(s, categoriaId ?? null));
  }

  // requester opcional: chamado internamente por update/setStatus/duplicate/remove sem
  // requester (a checagem de tenant já é feita por eles logo em seguida) — só a rota
  // pública GET /:id passa requester aqui.
  async get(id: string, requester?: RequestingUser): Promise<CustomService> {
    const svc = await this.repo.findOne({ where: { id } });
    if (!svc) throw new NotFoundException('Serviço não encontrado');
    if (requester) assertTenantAccess(svc.tenantId, requester);
    return svc;
  }

  async create(tenantId: string, dto: CreateCustomServiceDto, requester: RequestingUser): Promise<CustomService> {
    tenantId = resolveTenantForCreate(tenantId, requester);
    const novo = await this.repo.save(this.repo.create({ ...dto, tenantId }));
    await this.auditLogsService.log({ tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_CRIACAO', resource: 'custom_service', resourceId: novo.id });
    return novo;
  }

  async update(id: string, dto: UpdateCustomServiceDto, requester: RequestingUser, action = 'CUSTOM_SERVICE_EDICAO'): Promise<CustomService> {
    const svc = await this.get(id);
    assertTenantAccess(svc.tenantId, requester);
    // `config` é JSONB — TypeORM .update() substitui a coluna inteira, então
    // um patch parcial (ex.: só mudou o nome) não pode mandar um config
    // truncado sem perder o resto (precificação, compatibilidade etc.).
    // Sempre fundir com o config já salvo.
    const merged = dto.config ? { ...dto, config: { ...svc.config, ...dto.config } } : dto;
    await this.repo.update(id, merged);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId: requester.sub, action, resource: 'custom_service', resourceId: id });
    return this.get(id);
  }

  async setStatus(id: string, status: CustomServiceStatus, requester: RequestingUser): Promise<CustomService> {
    const action = status === CustomServiceStatus.ATIVO ? 'CUSTOM_SERVICE_ATIVACAO'
      : status === CustomServiceStatus.ARQUIVADO ? 'CUSTOM_SERVICE_ARQUIVAMENTO' : 'CUSTOM_SERVICE_DESATIVACAO';
    return this.update(id, { status }, requester, action);
  }

  async duplicate(id: string, requester: RequestingUser): Promise<CustomService> {
    const orig = await this.get(id);
    assertTenantAccess(orig.tenantId, requester);
    const copia = await this.repo.save(this.repo.create({
      ...orig, id: undefined, nome: `${orig.nome} (cópia)`, codigo: orig.codigo ? `${orig.codigo}-2` : undefined,
      utilizacao: 0, receita: 0,
    }));
    await this.auditLogsService.log({ tenantId: orig.tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_DUPLICACAO', resource: 'custom_service', resourceId: copia.id });
    return copia;
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    const svc = await this.get(id);
    assertTenantAccess(svc.tenantId, requester);
    await this.repo.delete(id);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_EXCLUSAO', resource: 'custom_service', resourceId: id });
  }

  // ─── Resumo ───────────────────────────────────────────────────────────────
  // distribuição financeira lida do JSON config.distribuicao (mesma regra do
  // antigo mock): { modo: 'FIXO'|'PERCENTUAL'|'HIBRIDO', motorista, franquia, matriz }.
  async resumo(requester: RequestingUser, tenantId?: string): Promise<ResumoServicos> {
    const servicos = await this.list(requester, tenantId);
    const ativos = servicos.filter((s) => s.status === CustomServiceStatus.ATIVO);
    const receitaTotal = servicos.reduce((acc, s) => acc + Number(s.receita), 0);
    const corridas = servicos.reduce((acc, s) => acc + s.utilizacao, 0);

    const distribuicaoDe = (s: CustomService) => (s.config?.distribuicao as any) ?? { modo: 'PERCENTUAL', motorista: 70, franquia: 20, matriz: 10 };
    const receitaMotoristas = servicos.reduce((acc, s) => { const d = distribuicaoDe(s); return acc + Number(s.receita) * (d.modo === 'FIXO' ? 0.7 : (d.motorista ?? 70) / 100); }, 0);
    const receitaFranquias = servicos.reduce((acc, s) => { const d = distribuicaoDe(s); return acc + Number(s.receita) * (d.modo === 'FIXO' ? 0.2 : (d.franquia ?? 20) / 100); }, 0);
    const receitaMatriz = servicos.reduce((acc, s) => { const d = distribuicaoDe(s); return acc + Number(s.receita) * (d.modo === 'FIXO' ? 0.1 : (d.matriz ?? 10) / 100); }, 0);
    const maisUtilizado = [...servicos].sort((a, b) => b.utilizacao - a.utilizacao)[0] ?? null;

    return {
      total: servicos.length,
      ativos: ativos.length,
      inativos: servicos.filter((s) => s.status === CustomServiceStatus.INATIVO).length,
      arquivados: servicos.filter((s) => s.status === CustomServiceStatus.ARQUIVADO).length,
      receitaTotal, receitaMotoristas, receitaFranquias, receitaMatriz,
      corridasComServicos: corridas,
      taxaUtilizacao: servicos.length ? Math.round((ativos.length / servicos.length) * 100) : 0,
      maisUtilizado: maisUtilizado?.nome ?? null,
    };
  }
}
