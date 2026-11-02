import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CustomService, CustomServiceStatus } from './entities/custom-service.entity';
import { CustomServiceCategory } from './entities/custom-service-category.entity';
import { CreateCustomServiceDto, UpdateCustomServiceDto, CreateCustomServiceCategoryDto, UpdateCustomServiceCategoryDto } from './dto/custom-service.dto';
import { isCustomServiceCompativelComCategoria } from './custom-service-compatibility';
import { isCustomServiceDisponivelNaArea } from './custom-service-geo';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { Tenant } from '../tenants/entities/tenant.entity';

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

// Gate de Correção (Achado 1) — sub-chaves de `config` que são objetos e
// precisam de merge por dentro (nunca substituição integral). `areas` fica
// de fora de propósito: é array, substituição integral é o comportamento
// correto ali.
const CONFIG_OBJECT_KEYS = [
  'precificacao', 'compatibilidade', 'distribuicao', 'regras', 'uploadFotos', 'aprovacao', 'multa',
] as const;

// Gate Final (Achado G) — Distribuição Financeira manual (`herdarSplitPadrao`
// não true) precisa somar 100% entre motorista/franquia; antes disso não
// era validado em lugar nenhum (`PATCH` com soma 95% era aceito com 200).
// A liquidação real (`CorridasService.liquidarRepasses`) já normaliza a
// proporção internamente e nunca deixa o dinheiro real quebrar 100% por
// construção — este check é sobre a CONFIGURAÇÃO exibida/agregada nas
// telas (Dashboard/Relatórios), que soma os dois percentuais direto.
function validarDistribuicao(config: Record<string, unknown> | undefined): void {
  const dist = config?.distribuicao as { herdarSplitPadrao?: boolean; motorista?: number; franquia?: number } | undefined;
  if (!dist || dist.herdarSplitPadrao === true) return;
  const { motorista, franquia } = dist;
  if (motorista === undefined && franquia === undefined) return;
  const soma = Number(motorista ?? 0) + Number(franquia ?? 0);
  if (Math.abs(soma - 100) > 0.01) {
    throw new BadRequestException(`Distribuição Financeira manual precisa somar 100% entre Motorista e Franquia (recebido: ${soma}%)`);
  }
}

function mergeCustomServiceConfig(
  atual: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const base = atual ?? {};
  const merged: Record<string, unknown> = { ...base, ...patch };
  for (const key of CONFIG_OBJECT_KEYS) {
    const valorAtual = base[key];
    const valorPatch = patch[key];
    if (
      valorPatch && typeof valorPatch === 'object' && !Array.isArray(valorPatch) &&
      valorAtual && typeof valorAtual === 'object' && !Array.isArray(valorAtual)
    ) {
      const mesclado: Record<string, unknown> = { ...(valorAtual as Record<string, unknown>), ...(valorPatch as Record<string, unknown>) };
      // `precificacao.dinamica` é o único objeto aninhado 2 níveis abaixo —
      // sem este passo extra, um patch parcial de `dinamica` (ex.: só
      // `{horario:true}`) apagaria demanda/regiao/categoria da mesma forma
      // que o bug original apagava o resto de `precificacao`.
      if (key === 'precificacao') {
        const dinAtual = (valorAtual as Record<string, unknown>).dinamica;
        const dinPatch = (valorPatch as Record<string, unknown>).dinamica;
        if (dinPatch && typeof dinPatch === 'object' && !Array.isArray(dinPatch) && dinAtual && typeof dinAtual === 'object' && !Array.isArray(dinAtual)) {
          mesclado.dinamica = { ...(dinAtual as Record<string, unknown>), ...(dinPatch as Record<string, unknown>) };
        }
      }
      merged[key] = mesclado;
    }
  }
  return merged;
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

    @InjectRepository(Tenant)
    private readonly tenantsRepo: Repository<Tenant>,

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

  // Missão Enterprise Gold Final (achado J) — busca paginada real (LIMIT/
  // OFFSET + COUNT no Postgres, nunca "trazer tudo e paginar em memória") pro
  // seletor "Selecione o Serviço" das telas de configuração por serviço.
  // `limit` sempre travado num teto (nunca confia num valor absurdo vindo da
  // query string — CAT-04/RBAC já ensinaram essa lição noutros módulos).
  async search(
    requester: RequestingUser, tenantId: string | undefined,
    { q, limit, offset }: { q?: string; limit?: number; offset?: number },
  ): Promise<{ data: CustomService[]; total: number }> {
    const scope = scopeParaLeitura(requester, tenantId);
    const take = Math.min(Math.max(limit ?? 30, 1), 100);
    const skip = Math.max(offset ?? 0, 0);
    const query = this.repo.createQueryBuilder('s').orderBy('s.ordem', 'ASC').take(take).skip(skip);
    if (scope) query.andWhere('s.tenant_id = :tenantId', { tenantId: scope });
    if (q?.trim()) query.andWhere('s.nome ILIKE :q', { q: `%${q.trim()}%` });
    const [data, total] = await query.getManyAndCount();
    return { data, total };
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
    const [servicos, tenant] = await Promise.all([
      this.repo.createQueryBuilder('s')
        .where('s.tenant_id = :tenantId', { tenantId })
        .andWhere('s.status = :status', { status: CustomServiceStatus.ATIVO })
        .andWhere('s.disponibilidade IN (:...disp)', { disp: ['PASSAGEIRO', 'AMBOS'] })
        .orderBy('s.ordem', 'ASC')
        .getMany(),
      this.tenantsRepo.findOne({ where: { id: tenantId } }),
    ]);
    return servicos.filter((s) =>
      isCustomServiceCompativelComCategoria(s, categoriaId ?? null) &&
      isCustomServiceDisponivelNaArea(s, { cidade: tenant?.city ?? null, estado: tenant?.state ?? null }),
    );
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
    validarDistribuicao(dto.config);
    const novo = await this.repo.save(this.repo.create({ ...dto, tenantId }));
    // Gate Final (Achado H) — `metadata` (payload before/after) era sempre
    // `undefined` em toda mutação de CRUD de serviço; na criação "before" é
    // vazio por definição, "after" é o registro persistido.
    await this.auditLogsService.log({ tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_CRIACAO', resource: 'custom_service', resourceId: novo.id, metadata: { before: null, after: novo } });
    return novo;
  }

  async update(id: string, dto: UpdateCustomServiceDto, requester: RequestingUser, action = 'CUSTOM_SERVICE_EDICAO'): Promise<CustomService> {
    const svc = await this.get(id);
    assertTenantAccess(svc.tenantId, requester);
    // `config` é JSONB — TypeORM .update() substitui a coluna inteira, então
    // um patch parcial (ex.: só mudou o nome) não pode mandar um config
    // truncado sem perder o resto (precificação, compatibilidade etc.).
    // Sempre fundir com o config já salvo.
    //
    // Gate de Correção (Achado 1) — o merge anterior (`{ ...svc.config,
    // ...dto.config }`) só mesclava o PRIMEIRO nível: um PATCH parcial de
    // qualquer sub-chave (precificacao/compatibilidade/distribuicao/regras/
    // uploadFotos/aprovacao/multa) substituía o objeto inteiro daquela
    // sub-chave, apagando os campos não enviados — provado ao vivo na
    // auditoria adversarial (Etapa A). Agora cada sub-chave conhecida é
    // mesclada por dentro (merge de 1 nível dentro dela, suficiente pois
    // nenhuma delas tem objetos aninhados 2 níveis abaixo — exceto
    // `precificacao.dinamica`, tratada explicitamente). `areas` é array
    // (lista de zonas geográficas) — substituição integral é o comportamento
    // correto, mesclar por posição não faz sentido semântico.
    const merged = dto.config ? { ...dto, config: mergeCustomServiceConfig(svc.config, dto.config) } : dto;
    validarDistribuicao(merged.config as Record<string, unknown> | undefined);
    await this.repo.update(id, merged);
    const atualizado = await this.get(id);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId: requester.sub, action, resource: 'custom_service', resourceId: id, metadata: { before: svc, after: atualizado } });
    return atualizado;
  }

  async setStatus(id: string, status: CustomServiceStatus, requester: RequestingUser): Promise<CustomService> {
    // `@Body('status')` não passa por DTO — sem esta checagem um valor fora do
    // enum chegava ao Postgres e virava 500 em vez de 400.
    if (!Object.values(CustomServiceStatus).includes(status)) {
      throw new BadRequestException(`Status inválido. Use: ${Object.values(CustomServiceStatus).join(', ')}`);
    }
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
    await this.auditLogsService.log({ tenantId: orig.tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_DUPLICACAO', resource: 'custom_service', resourceId: copia.id, metadata: { origemId: orig.id, after: copia } });
    return copia;
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    const svc = await this.get(id);
    assertTenantAccess(svc.tenantId, requester);
    await this.repo.delete(id);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_EXCLUSAO', resource: 'custom_service', resourceId: id, metadata: { before: svc, after: null } });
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
