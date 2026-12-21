import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CustomService, CustomServiceDisponibilidade, CustomServiceStatus } from './entities/custom-service.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { executarComoTenant } from '../common/rls/rls-context';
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

// Modelo simples (2026-12): o preço é sempre FIXO em reais e o servidor monta
// `config.precificacao`. O serviço NÃO guarda divisão própria: no fechamento a
// receita segue a modalidade do motorista (Comissão/Híbrido → % da franquia do
// plano; Mensalista/Diarista → 100% motorista). Ver resolveSplitHerdadoServico.
function precificacaoFixa(valor: number) {
  return { tipo: 'FIXO', valor: Math.round(Number(valor) * 100) / 100 };
}

/** Motorista que ainda pode passar a oferecer o serviço (não saiu da operação). */
const STATUS_MOTORISTA_AVISAVEL = ['PENDENTE', 'EM_ANALISE', 'DOCUMENTACAO_PENDENTE', 'AGUARDANDO_CORRECAO', 'ATIVO', 'SUSPENSO'];
const LOTE_AVISOS = 25;

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const DIA_MS = 86_400_000;
/** "Hoje" no fuso de Brasília, como data UTC à meia-noite. */
function hojeBrasilia(): Date {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function lerData(v: string | undefined): Date | null {
  if (!v || !DATA_ISO.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
}
const isoData = (d: Date) => d.toISOString().slice(0, 10);
/** Data (AAAA-MM-DD) deslocada `dias` para trás. */
const anteriorDe = (data: string, dias: number) => isoData(new Date(new Date(`${data}T00:00:00Z`).getTime() - dias * DIA_MS));

/**
 * Normaliza o filtro de datas do dashboard: padrão = últimos 30 dias até hoje;
 * datas inválidas são recusadas com 400; o intervalo vai no máximo a 366 dias.
 * Devolve `ate` EXCLUSIVO (dia seguinte ao último dia incluído).
 */
export function periodoDashboard(deStr?: string, ateStr?: string): { de: string; ate: string; dias: number } {
  if ((deStr && !lerData(deStr)) || (ateStr && !lerData(ateStr))) {
    throw new BadRequestException('Datas inválidas. Use o formato AAAA-MM-DD.');
  }
  const ateIncl = lerData(ateStr) ?? hojeBrasilia();
  const de = lerData(deStr) ?? new Date(ateIncl.getTime() - 29 * DIA_MS);
  if (de > ateIncl) throw new BadRequestException('A data inicial não pode ser depois da final.');
  const dias = Math.round((ateIncl.getTime() - de.getTime()) / DIA_MS) + 1;
  if (dias > 366) throw new BadRequestException('Escolha um período de até 1 ano.');
  return { de: isoData(de), ate: isoData(new Date(ateIncl.getTime() + DIA_MS)), dias };
}

export interface DashboardServicos {
  /** Período efetivo (inclusivo), AAAA-MM-DD. */
  de: string;
  ate: string;
  granularidade: 'dia' | 'semana' | 'mes';
  visao: 'REDE' | 'FRANQUIA';
  receita: number;
  receitaMotoristas: number;
  receitaFranquia: number;
  corridasComServico: number;
  servicosVendidos: number;
  ticketMedio: number;
  corridasFinalizadas: number;
  percentualCorridas: number;
  /** % em relação ao período anterior de mesmo tamanho; null sem base. */
  variacaoReceita: number | null;
  variacaoCorridas: number | null;
  motoristasAtivos: number;
  motoristasComServico: number;
  adesaoMotoristas: number;
  /** Evolução: total e receita por serviço (id → R$) em cada intervalo. */
  serie: Array<{ inicio: string; corridas: number; receita: number; porServico: Record<string, number> }>;
  porServico: Array<{ id: string; nome: string; icone: string; cor: string; status: string; franquia: string; valor: number; usos: number; receita: number; motoristas: number }>;
  /** Ranking das franquias por receita de serviços (só na visão de rede). */
  porFranquia: Array<{
    posicao: number; id: string; nome: string; status: string; corridas: number; servicosVendidos: number; receita: number;
    ticketMedio: number; variacaoReceita: number | null; participacao: number; servicosAtivos: number; motoristasAtivos: number; adesaoMotoristas: number;
  }>;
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

    private readonly notificationsService: NotificationsService,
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
    const q = this.repo.createQueryBuilder('s').orderBy('s.ordem', 'ASC').addOrderBy('s.created_at', 'ASC');
    if (scope) q.where('s.tenant_id = :tenantId', { tenantId: scope });
    return q.getMany();
  }

  /**
   * Lista do painel: cada serviço com quantos motoristas aceitaram oferecê-lo
   * (vínculo ativo em driver_service_options, motorista não excluído, do mesmo
   * tenant do serviço). Uma consulta agregada, nunca N+1.
   */
  async listComAdesao(requester: RequestingUser, tenantId?: string): Promise<Array<CustomService & {
    motoristasAceitaram: number; corridas30d: number; receita30d: number; ultimoUso: string | null;
  }>> {
    const servicos = await this.list(requester, tenantId);
    if (servicos.length === 0) return [];
    const ids = servicos.map((s) => s.id);
    const [adesao, uso]: [
      Array<{ service_option_id: string; total: string }>,
      Array<{ servico_id: string; corridas: string; receita: string; ultimo: Date | null }>,
    ] = await Promise.all([
      this.repo.manager.query(
        `SELECT o.service_option_id, COUNT(*)::text AS total
           FROM driver_service_options o
           JOIN motoristas m ON m.id = o.driver_id AND m.deleted_at IS NULL
          WHERE o.active = true AND o.tenant_id = m.tenant_id AND o.service_option_id = ANY($1::uuid[])
          GROUP BY o.service_option_id`,
        [ids],
      ),
      // Uso real = o que o fechamento da corrida efetivamente cobrou por
      // serviço (settlement_outbox guarda o rateio de cada corrida finalizada).
      this.repo.manager.query(
        `SELECT e->>'servicoId' AS servico_id,
                COUNT(*) FILTER (WHERE so.created_at >= now() - interval '30 days')::text AS corridas,
                COALESCE(SUM((e->>'valor')::numeric) FILTER (WHERE so.created_at >= now() - interval '30 days'), 0)::text AS receita,
                MAX(so.created_at) AS ultimo
           FROM settlement_outbox so
           CROSS JOIN LATERAL jsonb_array_elements(COALESCE(so.payload->'splitsServicosPersonalizados', '[]'::jsonb)) e
          WHERE e->>'servicoId' = ANY($1::text[])
          GROUP BY 1`,
        [ids],
      ),
    ]);
    const porServico = new Map(adesao.map((r) => [r.service_option_id, Number(r.total)]));
    const usoPorServico = new Map(uso.map((r) => [r.servico_id, r]));
    return servicos.map((s) => {
      const u = usoPorServico.get(s.id);
      return {
        ...s,
        motoristasAceitaram: porServico.get(s.id) ?? 0,
        corridas30d: Number(u?.corridas ?? 0),
        receita30d: Math.round(Number(u?.receita ?? 0) * 100) / 100,
        ultimoUso: u?.ultimo ? new Date(u.ultimo).toISOString() : null,
      };
    });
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
    const { valor, ...campos } = dto;
    const novo = await this.repo.save(this.repo.create({
      ...campos,
      tenantId,
      // Passageiro escolhe e motorista aceita: sempre visível aos dois lados.
      disponibilidade: CustomServiceDisponibilidade.AMBOS,
      config: { precificacao: precificacaoFixa(valor) },
    }));
    // Gate Final (Achado H) — auditoria com before/after; na criação "before" é vazio.
    await this.auditLogsService.log({ tenantId, userId: requester.sub, action: 'CUSTOM_SERVICE_CRIACAO', resource: 'custom_service', resourceId: novo.id, metadata: { before: null, after: novo } });
    if (novo.status === CustomServiceStatus.ATIVO) this.avisarMotoristas(novo);
    return novo;
  }

  async update(id: string, dto: UpdateCustomServiceDto, requester: RequestingUser, action = 'CUSTOM_SERVICE_EDICAO'): Promise<CustomService> {
    const svc = await this.get(id);
    assertTenantAccess(svc.tenantId, requester);
    const { valor, ...campos } = dto;
    // O serviço só guarda o preço: a divisão segue a modalidade do motorista.
    const patch: Partial<CustomService> = { ...campos };
    if (valor !== undefined) patch.config = { precificacao: precificacaoFixa(valor) };
    if (Object.keys(patch).length > 0) await this.repo.update(id, patch);
    const atualizado = await this.get(id);
    await this.auditLogsService.log({ tenantId: svc.tenantId, userId: requester.sub, action, resource: 'custom_service', resourceId: id, metadata: { before: svc, after: atualizado } });
    // Serviço que passou a valer agora (estava inativo/arquivado): avisa quem ainda não oferece.
    if (svc.status !== CustomServiceStatus.ATIVO && atualizado.status === CustomServiceStatus.ATIVO) this.avisarMotoristas(atualizado);
    return atualizado;
  }

  /**
   * Avisa os motoristas da franquia que um serviço novo está disponível para
   * ativar (in-app + push, referência SERVICO_PERSONALIZADO → o app abre a
   * tela "Meus serviços"). Só quem ainda não oferece o serviço e não saiu da
   * operação. Melhor-esforço e fora do request: nunca segura nem derruba o
   * salvamento; envia em lotes para não abrir centenas de envios de uma vez.
   */
  private avisarMotoristas(servico: CustomService): void {
    void executarComoTenant(servico.tenantId, 'aviso-servico-personalizado', async () => {
      const motoristas: Array<{ user_id: string }> = await this.repo.manager.query(
        `SELECT m.user_id
           FROM motoristas m
          WHERE m.tenant_id = $1 AND m.deleted_at IS NULL AND m.user_id IS NOT NULL
            AND m.status::text = ANY($2::text[])
            AND NOT EXISTS (
              SELECT 1 FROM driver_service_options o
               WHERE o.driver_id = m.id AND o.service_option_id = $3 AND o.active = true)`,
        [servico.tenantId, STATUS_MOTORISTA_AVISAVEL, servico.id],
      );
      const valor = Number((servico.config?.precificacao as { valor?: number } | undefined)?.valor ?? 0);
      const preco = valor > 0 ? ` (+ ${valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} por corrida)` : '';
      const titulo = 'Novo serviço disponível';
      const corpo = `${servico.nome}${preco}. Ative em "Meus serviços" para receber corridas com esse serviço.`;
      for (let i = 0; i < motoristas.length; i += LOTE_AVISOS) {
        await Promise.all(motoristas.slice(i, i + LOTE_AVISOS).map((m) =>
          this.notificationsService.notifyWithPush(m.user_id, servico.tenantId, titulo, corpo, servico.id, 'SERVICO_PERSONALIZADO')
            .catch(() => null)));
      }
    }).catch(() => undefined);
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
  /**
   * Dashboard de Serviços Personalizados — métricas reais do período, tiradas
   * do que o fechamento de cada corrida efetivamente cobrou por serviço
   * (`settlement_outbox.payload.splitsServicosPersonalizados`), nunca dos
   * contadores legados `utilizacao`/`receita` (nunca alimentados).
   * Escopo: franquia vê só a própria; Matriz vê uma franquia (?tenantId) ou a
   * rede inteira (sem tenant), e só na visão de rede recebe o ranking por franquia.
   * Período: [de, ate] inclusivos em datas (fuso de Brasília), até 366 dias;
   * a evolução agrupa por dia (≤ 62 dias), semana (≤ 180) ou mês.
   */
  async dashboard(requester: RequestingUser, tenantId: string | undefined, filtro: { de?: string; ate?: string }): Promise<DashboardServicos> {
    const scope = scopeParaLeitura(requester, tenantId) ?? null;
    const { de, ate, dias } = periodoDashboard(filtro.de, filtro.ate);
    const granularidade: 'dia' | 'semana' | 'mes' = dias <= 62 ? 'dia' : dias <= 180 ? 'semana' : 'mes';
    const passo = granularidade === 'dia' ? '1 day' : granularidade === 'semana' ? '1 week' : '1 month';
    const trunc = granularidade === 'dia' ? 'day' : granularidade === 'semana' ? 'week' : 'month';
    // $1 escopo · $2 início · $3 fim (exclusivo) · $4 início do período anterior
    const p = [scope, de, ate, anteriorDe(de, dias)];
    const local = `(so.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')`;
    const usos = `FROM settlement_outbox so
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(so.payload->'splitsServicosPersonalizados', '[]'::jsonb)) e
      WHERE ($1::uuid IS NULL OR so.tenant_id = $1::uuid)`;
    const noPeriodo = `${local} >= $2::date AND ${local} < $3::date`;
    const noAnterior = `${local} >= $4::date AND ${local} < $2::date`;
    const q = this.repo.manager;

    const [totais, finalizadas, serie, porServico, adesao, porFranquia] = await Promise.all([
      q.query(
        `SELECT
           COUNT(DISTINCT so.corrida_id) FILTER (WHERE ${noPeriodo})::int AS corridas,
           COUNT(*) FILTER (WHERE ${noPeriodo})::int AS usos,
           COALESCE(SUM((e->>'valor')::numeric) FILTER (WHERE ${noPeriodo}), 0)::float AS receita,
           COALESCE(SUM((e->>'valorMotorista')::numeric) FILTER (WHERE ${noPeriodo}), 0)::float AS motorista,
           COALESCE(SUM((e->>'valorFranquia')::numeric) FILTER (WHERE ${noPeriodo}), 0)::float AS franquia,
           COUNT(DISTINCT so.corrida_id) FILTER (WHERE ${noAnterior})::int AS corridas_ant,
           COALESCE(SUM((e->>'valor')::numeric) FILTER (WHERE ${noAnterior}), 0)::float AS receita_ant
         ${usos} AND ${local} >= $4::date AND ${local} < $3::date`, p),
      q.query(
        `SELECT COUNT(*)::int AS total FROM corridas c
          WHERE c.status = 'FINALIZADA'
            AND (c.finalizado_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo') >= $2::date
            AND (c.finalizado_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo') < $3::date
            AND ($1::uuid IS NULL OR c.tenant_id = $1::uuid)`, p.slice(0, 3)),
      // Evolução: uma linha por (intervalo, serviço); o total por intervalo é somado aqui.
      q.query(
        `WITH buckets AS (
           SELECT generate_series(date_trunc('${trunc}', $2::date), $3::date - 1, interval '${passo}')::date AS b),
         uso AS (
           SELECT date_trunc('${trunc}', ${local})::date AS b, e->>'servicoId' AS servico,
                  COUNT(DISTINCT so.corrida_id)::int AS corridas, SUM((e->>'valor')::numeric)::float AS receita
           ${usos} AND ${noPeriodo} GROUP BY 1, 2)
         SELECT to_char(k.b, 'YYYY-MM-DD') AS inicio, u.servico, COALESCE(u.corridas, 0) AS corridas, COALESCE(u.receita, 0) AS receita
           FROM buckets k LEFT JOIN uso u ON u.b = k.b ORDER BY k.b`, p.slice(0, 3)),
      q.query(
        `WITH uso AS (
           SELECT e->>'servicoId' AS id, COUNT(*)::int AS usos, SUM((e->>'valor')::numeric)::float AS receita
           ${usos} AND ${noPeriodo} GROUP BY 1),
         adesao AS (
           SELECT o.service_option_id::text AS id, COUNT(*)::int AS motoristas
             FROM driver_service_options o JOIN motoristas m ON m.id = o.driver_id AND m.deleted_at IS NULL
            WHERE o.active = true GROUP BY 1)
         SELECT s.id, s.nome, s.icone, s.cor, s.status::text AS status, t.name AS franquia,
                COALESCE((s.config->'precificacao'->>'valor')::numeric, 0)::float AS valor,
                COALESCE(u.usos, 0) AS usos, COALESCE(u.receita, 0) AS receita, COALESCE(a.motoristas, 0) AS motoristas
           FROM custom_services s
           JOIN tenants t ON t.id = s.tenant_id
           LEFT JOIN uso u ON u.id = s.id::text
           LEFT JOIN adesao a ON a.id = s.id::text
          WHERE (s.status <> 'ARQUIVADO' OR u.usos > 0) AND ($1::uuid IS NULL OR s.tenant_id = $1::uuid)
          ORDER BY usos DESC, receita DESC, s.nome`, p.slice(0, 3)),
      q.query(
        `SELECT COUNT(*)::int AS ativos,
                COUNT(*) FILTER (WHERE EXISTS (
                  SELECT 1 FROM driver_service_options o JOIN custom_services s ON s.id = o.service_option_id
                   WHERE o.driver_id = m.id AND o.active = true AND s.status = 'ATIVO'))::int AS com_servico
           FROM motoristas m
          WHERE m.deleted_at IS NULL AND m.status = 'ATIVO' AND ($1::uuid IS NULL OR m.tenant_id = $1::uuid)`, [scope]),
      // Ranking das franquias (só na visão de rede): toda franquia em operação
      // ou que já vendeu algum serviço no período — inclusive as que ainda não
      // venderam, para a Matriz enxergar quem não está aproveitando o recurso.
      scope ? Promise.resolve([]) : q.query(
        `WITH uso AS (
           SELECT so.tenant_id, COUNT(DISTINCT so.corrida_id)::int AS corridas, COUNT(*)::int AS usos,
                  SUM((e->>'valor')::numeric)::float AS receita
             FROM settlement_outbox so
             CROSS JOIN LATERAL jsonb_array_elements(COALESCE(so.payload->'splitsServicosPersonalizados', '[]'::jsonb)) e
            WHERE ${noPeriodo} GROUP BY 1),
         anterior AS (
           SELECT so.tenant_id, SUM((e->>'valor')::numeric)::float AS receita
             FROM settlement_outbox so
             CROSS JOIN LATERAL jsonb_array_elements(COALESCE(so.payload->'splitsServicosPersonalizados', '[]'::jsonb)) e
            WHERE ${noAnterior} GROUP BY 1),
         catalogo AS (
           SELECT tenant_id, COUNT(*)::int AS ativos FROM custom_services WHERE status = 'ATIVO' GROUP BY 1),
         adesao AS (
           SELECT m.tenant_id, COUNT(*)::int AS motoristas,
                  COUNT(*) FILTER (WHERE EXISTS (
                    SELECT 1 FROM driver_service_options o JOIN custom_services cs ON cs.id = o.service_option_id
                     WHERE o.driver_id = m.id AND o.active = true AND cs.status = 'ATIVO'))::int AS com_servico
             FROM motoristas m WHERE m.deleted_at IS NULL AND m.status = 'ATIVO' GROUP BY 1)
         SELECT t.id, t.name AS nome, t.status::text AS status,
                COALESCE(u.corridas, 0) AS corridas, COALESCE(u.usos, 0) AS usos, COALESCE(u.receita, 0) AS receita,
                COALESCE(an.receita, 0) AS receita_ant, COALESCE(c.ativos, 0) AS servicos_ativos,
                COALESCE(a.motoristas, 0) AS motoristas, COALESCE(a.com_servico, 0) AS com_servico
           FROM tenants t
           LEFT JOIN uso u ON u.tenant_id = t.id
           LEFT JOIN anterior an ON an.tenant_id = t.id
           LEFT JOIN catalogo c ON c.tenant_id = t.id
           LEFT JOIN adesao a ON a.tenant_id = t.id
          WHERE $1::uuid IS NULL AND t.deleted_at IS NULL AND (t.status = 'ATIVO' OR u.receita > 0 OR c.ativos > 0)
          ORDER BY receita DESC, corridas DESC, t.name`, p),
    ]);

    const r2 = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;
    const pct = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 1000) / 10 : 0);
    const variacao = (atual: number, anterior: number) => (anterior > 0 ? Math.round(((atual - anterior) / anterior) * 1000) / 10 : null);
    const t = totais[0] ?? {};
    const corridas = Number(t.corridas ?? 0);
    const receita = Number(t.receita ?? 0);
    const corridasFinalizadas = Number(finalizadas[0]?.total ?? 0);
    const motoristasAtivos = Number(adesao[0]?.ativos ?? 0);
    const motoristasComServico = Number(adesao[0]?.com_servico ?? 0);

    const porIntervalo = new Map<string, { inicio: string; corridas: number; receita: number; porServico: Record<string, number> }>();
    for (const row of serie as Array<{ inicio: string; servico: string | null; corridas: number; receita: number }>) {
      const item = porIntervalo.get(row.inicio) ?? { inicio: row.inicio, corridas: 0, receita: 0, porServico: {} };
      if (row.servico) {
        item.corridas += Number(row.corridas);
        item.receita = r2(item.receita + Number(row.receita));
        item.porServico[row.servico] = r2(row.receita);
      }
      porIntervalo.set(row.inicio, item);
    }

    return {
      de,
      ate: anteriorDe(ate, 1),
      granularidade,
      visao: scope ? 'FRANQUIA' : 'REDE',
      receita: r2(receita),
      receitaMotoristas: r2(t.motorista),
      receitaFranquia: r2(t.franquia),
      corridasComServico: corridas,
      servicosVendidos: Number(t.usos ?? 0),
      ticketMedio: corridas > 0 ? r2(receita / corridas) : 0,
      corridasFinalizadas,
      percentualCorridas: pct(corridas, corridasFinalizadas),
      variacaoReceita: variacao(receita, Number(t.receita_ant ?? 0)),
      variacaoCorridas: variacao(corridas, Number(t.corridas_ant ?? 0)),
      motoristasAtivos,
      motoristasComServico,
      adesaoMotoristas: pct(motoristasComServico, motoristasAtivos),
      serie: [...porIntervalo.values()],
      porServico: (porServico as Array<Record<string, unknown>>).map((x) => ({
        id: x.id as string, nome: x.nome as string, icone: x.icone as string, cor: x.cor as string, status: x.status as string,
        franquia: x.franquia as string, valor: r2(x.valor), usos: Number(x.usos), receita: r2(x.receita), motoristas: Number(x.motoristas),
      })),
      porFranquia: (porFranquia as Array<Record<string, unknown>>).map((f, i) => {
        const corridasF = Number(f.corridas);
        const receitaF = Number(f.receita);
        return {
          posicao: i + 1, id: f.id as string, nome: f.nome as string, status: f.status as string,
          corridas: corridasF, servicosVendidos: Number(f.usos), receita: r2(receitaF),
          ticketMedio: corridasF > 0 ? r2(receitaF / corridasF) : 0,
          variacaoReceita: variacao(receitaF, Number(f.receita_ant)),
          participacao: pct(receitaF, receita),
          servicosAtivos: Number(f.servicos_ativos),
          motoristasAtivos: Number(f.motoristas),
          adesaoMotoristas: pct(Number(f.com_servico), Number(f.motoristas)),
        };
      }),
    };
  }

  async resumo(requester: RequestingUser, tenantId?: string): Promise<ResumoServicos> {
    const servicos = await this.list(requester, tenantId);
    const ativos = servicos.filter((s) => s.status === CustomServiceStatus.ATIVO);
    const receitaTotal = servicos.reduce((acc, s) => acc + Number(s.receita), 0);
    const corridas = servicos.reduce((acc, s) => acc + s.utilizacao, 0);

    const distribuicaoDe = (s: CustomService) => (s.config?.distribuicao as any) ?? { motorista: 80, franquia: 20 };
    const receitaMotoristas = servicos.reduce((acc, s) => acc + Number(s.receita) * (Number(distribuicaoDe(s).motorista ?? 80) / 100), 0);
    const receitaFranquias = servicos.reduce((acc, s) => acc + Number(s.receita) * (Number(distribuicaoDe(s).franquia ?? 20) / 100), 0);
    // A Matriz nunca recebe parte de serviço personalizado (FINANCIAL_RULES §3/§5, D1).
    const receitaMatriz = 0;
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
