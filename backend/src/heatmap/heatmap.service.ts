import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HeatmapSnapshot } from './entities/heatmap-snapshot.entity';
import { HeatmapCacheService } from './heatmap-cache.service';
import { HeatmapSnapshotEngine, GRID_DEG } from './heatmap-snapshot.engine';
import { TenantsService } from '../tenants/tenants.service';
import { TrackingService } from '../tracking/tracking.service';
import { MetricsService } from '../observability/metrics.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface HeatmapRequester {
  role: Role;
  tenantId?: string;
  sub?: string;
}

const DIAS_SEMANA_ISO = ['', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const STATUS_SNAPSHOT = new Set(['FINALIZADA', 'CANCELADA']);
// Gate Final — sem teto fixo de 500. Escopo de franquia: até LAYER_MARKER_MAX
// marcadores individuais (o frontend usa MarkerClusterer). Acima disso, ou em
// escopo de rede (10k-100k+ pontos são visualmente inúteis como marcadores),
// o servidor devolve CLUSTERS geográficos (grade LAYER_CLUSTER_GRID).
const LAYER_MARKER_MAX = 12_000;
const LAYER_CLUSTER_GRID = 0.02; // ~2,2 km

// Resolve o escopo de tenant do Mapa de Calor a partir do JWT — NUNCA confia
// no ?tenantId= vindo de um papel de franquia. Igual readScopeOrDeny de
// CorridasService, replicado aqui para o módulo não depender do interno de
// corridas.
export function resolveHeatmapScope(user: HeatmapRequester, tenantIdParam?: string): { tenantId?: string; isMaster: boolean } {
  const isMaster = ADMIN_ROLES.includes(user.role);
  if (isMaster) return { tenantId: tenantIdParam || undefined, isMaster: true };
  if (user.tenantId) return { tenantId: user.tenantId, isMaster: false };
  throw new ForbiddenException('Usuário sem operação vinculada não pode consultar o Mapa de Calor');
}

@Injectable()
export class HeatmapService {
  constructor(
    @InjectRepository(HeatmapSnapshot)
    private readonly repo: Repository<HeatmapSnapshot>,
    private readonly cache: HeatmapCacheService,
    private readonly engine: HeatmapSnapshotEngine,
    private readonly tenantsService: TenantsService,
    private readonly trackingService: TrackingService,
    private readonly metrics: MetricsService,
  ) {}

  private get db() {
    return this.repo.manager;
  }

  private static hoje(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private static toDia(iso?: string, fallback?: string): string | undefined {
    if (!iso) return fallback;
    const t = Date.parse(iso);
    if (Number.isNaN(t)) throw new BadRequestException('Data inválida — informe ISO 8601.');
    return new Date(t).toISOString().slice(0, 10);
  }
  private static addDias(iso: string, n: number): string {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  private static difDias(de: string, ate: string): number {
    return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400_000);
  }
  private static minDia(a: string, b: string): string { return a < b ? a : b; }
  private static maxDia(a: string, b: string): string { return a > b ? a : b; }

  // Cobertura contígua dos snapshots para o escopo (linha de total do dia).
  // Escopo de rede lê a cobertura do PRÓPRIO heatmap_network_snapshots (nunca
  // heatmap_snapshots) — as duas tabelas são escritas na mesma transação de
  // recomputarDia, então a cobertura é idêntica; só troca a fonte da leitura.
  private async coberturaSnapshot(tenantId?: string): Promise<{ min: string; max: string } | null> {
    const r = tenantId
      ? await this.db.query(
          `SELECT MIN(data_referencia)::text AS min, MAX(data_referencia)::text AS max
           FROM heatmap_snapshots WHERE hora_referencia = -1 AND tenant_id = $1`,
          [tenantId],
        )
      : await this.db.query(
          `SELECT MIN(data_referencia)::text AS min, MAX(data_referencia)::text AS max
           FROM heatmap_network_snapshots WHERE tenant_id IS NULL AND hora_referencia = -1`,
        );
    return r?.[0]?.min ? { min: r[0].min, max: r[0].max } : null;
  }

  // ─────────────────────────── MODO 1/2 — mapa principal ───────────────────
  async getHeatmap(params: {
    user: HeatmapRequester;
    tenantIdParam?: string;
    dataInicial?: string;
    dataFinal?: string;
    status?: string;
    layers?: string[];
  }) {
    const t0 = performance.now();
    const { tenantId, isMaster } = resolveHeatmapScope(params.user, params.tenantIdParam);
    const modo = tenantId ? 'franquia' : 'rede';

    const hoje = HeatmapService.hoje();
    const padraoInicio = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const diaInicio = HeatmapService.toDia(params.dataInicial, padraoInicio)!;
    const diaFim = HeatmapService.toDia(params.dataFinal, hoje)!;
    if (diaInicio > diaFim) throw new BadRequestException('dataInicial posterior a dataFinal.');

    const status = params.status && params.status !== 'Todas' ? params.status : undefined;
    // Snapshot cobre "todas", FINALIZADA e CANCELADA. Qualquer outro status do
    // enum (SOLICITADA, EM_ANDAMENTO, ...) é uma fatia pequena e cai no caminho
    // ao vivo (bounded por escopo + janela) — documentado em meta.fonte.
    const statusForaDoSnapshot = status != null && !STATUS_SNAPSHOT.has(status);

    const layers = params.layers ?? ['franquias'];
    const rawKey = `${isMaster ? (tenantId ? `t:${tenantId}` : 'rede') : `t:${tenantId}`}:heatmap:${diaInicio}_${diaFim}:${status ?? 'all'}:${layers.sort().join(',')}`;

    const { value, hit } = await this.cache.wrap(rawKey, async () => {
      const ta0 = performance.now();
      const ontem = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
      const fimHistorico = diaFim < hoje ? diaFim : ontem;
      const usaHoje = diaFim >= hoje;
      const temHistorico = diaInicio <= fimHistorico;

      let base: AggBase;
      let fonte: 'snapshot' | 'live' | 'mista';
      let gapDias = 0;

      if (statusForaDoSnapshot) {
        // Status sem coluna materializada → tudo ao vivo (fatia pequena).
        base = await this.aggLive(tenantId, diaInicio, diaFim, status);
        fonte = 'live';
      } else if (!temHistorico) {
        // Janela inteiramente "hoje".
        base = await this.aggLive(tenantId, hoje, hoje, status);
        fonte = 'live';
      } else {
        // Cobertura real dos snapshots para este escopo. O que o snapshot NÃO
        // cobre dentro da janela histórica (típico: prefixo anterior ao
        // backfill, ou D-1/D-2 antes do cron da madrugada) é agregado ao vivo —
        // o resultado é SEMPRE exato, nunca há buraco silencioso.
        const cov = await this.coberturaSnapshot(tenantId);
        const partes: AggBase[] = [];
        if (!cov) {
          partes.push(await this.aggLive(tenantId, diaInicio, fimHistorico, status));
          gapDias += HeatmapService.difDias(diaInicio, fimHistorico) + 1;
        } else {
          const snapDe = HeatmapService.maxDia(diaInicio, cov.min);
          const snapAte = HeatmapService.minDia(fimHistorico, cov.max);
          if (snapDe <= snapAte) {
            partes.push(tenantId
              ? await this.aggSnapshot(tenantId, snapDe, snapAte, status)
              : await this.aggNetworkSnapshot(snapDe, snapAte, status));
          }
          if (diaInicio < cov.min) {
            const ate = HeatmapService.minDia(fimHistorico, HeatmapService.addDias(cov.min, -1));
            if (diaInicio <= ate) { partes.push(await this.aggLive(tenantId, diaInicio, ate, status)); gapDias += HeatmapService.difDias(diaInicio, ate) + 1; }
          }
          if (fimHistorico > cov.max) {
            const de = HeatmapService.maxDia(diaInicio, HeatmapService.addDias(cov.max, 1));
            if (de <= fimHistorico) { partes.push(await this.aggLive(tenantId, de, fimHistorico, status)); gapDias += HeatmapService.difDias(de, fimHistorico) + 1; }
          }
        }
        base = partes.reduce((a, b) => mergeAgg(a, b), emptyAgg());
        fonte = gapDias > 0 ? 'mista' : 'snapshot';
      }

      if (usaHoje && !statusForaDoSnapshot && temHistorico) {
        base = mergeAgg(base, await this.aggLive(tenantId, hoje, hoje, status));
        if (fonte === 'snapshot') fonte = 'mista';
      }

      // Gate Final — motoristas/passageiros ÚNICOS vêm 100% de snapshot:
      //  · janela padrão da UI (7/15/30/90 d trailing) → heatmap_window_uniques
      //    (DISTINCT exato, pré-calculado pelo engine)
      //  · 1 dia (Hoje/Ontem)                          → heatmap_daily_uniques (exato)
      //  · janela custom                               → SUM(heatmap_daily_uniques)
      //    (cota superior — marcada em meta.uniquesFonte)
      // ZERO COUNT(DISTINCT) em runtime.
      const uniques = await this.uniquesJanela(tenantId, diaInicio, diaFim, hoje);
      for (const f of base.franquias) {
        const d = uniques.porTenant.get(f.tenantId);
        f.motoristasEnvolvidos = d?.m ?? 0;
        f.passageirosEnvolvidos = d?.p ?? 0;
      }

      const tenantIds = base.franquias.map((f) => f.tenantId).filter(Boolean);
      const tenants = tenantIds.length ? await this.tenantsService.findByIds(tenantIds) : [];
      const nomes = new Map(tenants.map((t) => [t.id, t.name]));

      const franquias = base.franquias
        .map((f) => ({
          tenantId: f.tenantId,
          nome: nomes.get(f.tenantId) ?? 'Franquia removida',
          corridas: f.corridas,
          finalizadas: f.finalizadas,
          canceladas: f.canceladas,
          motoristasEnvolvidos: f.motoristasEnvolvidos,
          passageirosEnvolvidos: f.passageirosEnvolvidos,
          receita: +Number(f.receita).toFixed(2),
          centro: f.centroPeso > 0 ? { lat: +(f.centroLatSoma / f.centroPeso).toFixed(6), lng: +(f.centroLngSoma / f.centroPeso).toFixed(6) } : { lat: 0, lng: 0 },
          horariosPico: [...f.porHora.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h]) => `${String(h).padStart(2, '0')}h`),
        }))
        .sort((a, b) => b.corridas - a.corridas);

      const totais = franquias.reduce(
        (acc, f) => ({
          corridas: acc.corridas + f.corridas,
          finalizadas: acc.finalizadas + f.finalizadas,
          canceladas: acc.canceladas + f.canceladas,
          motoristasEnvolvidos: acc.motoristasEnvolvidos + f.motoristasEnvolvidos,
          passageirosEnvolvidos: acc.passageirosEnvolvidos + f.passageirosEnvolvidos,
          receita: acc.receita + f.receita,
        }),
        { corridas: 0, finalizadas: 0, canceladas: 0, motoristasEnvolvidos: 0, passageirosEnvolvidos: 0, receita: 0 },
      );

      const diaMaisMovimentado = base.porDiaSemana.size
        ? DIAS_SEMANA_ISO[[...base.porDiaSemana.entries()].sort((a, b) => b[1] - a[1])[0][0]]
        : null;

      // Gate Final — o blob de calor em escopo de REDE (mapa nacional) não
      // precisa da grade de 5,5 km: reagrupa numa grade mais grossa quando
      // passa de ~1500 células, cortando o payload e o custo de render sem
      // perder a leitura de densidade. Escopo de franquia mantém a grade fina.
      const points = (!tenantId && base.celulas.length > 1500)
        ? this.coarsenCells(base.celulas, 0.15)
        : base.celulas.map((c) => ({ lat: c.lat, lng: c.lng, weight: c.weight }));

      const camadas: Record<string, unknown> = {};
      const escopo: 'rede' | 'franquia' = tenantId ? 'franquia' : 'rede';
      if (layers.includes('motoristas')) camadas.motoristas = await this.layerMotoristas(params.user, tenantId, escopo);
      if (layers.includes('passageiros')) camadas.passageiros = await this.layerPassageiros(tenantId, diaInicio, diaFim, escopo);
      // Gate Final — achados 6/7: MASTER vê TODOS os motoristas/passageiros
      // CADASTRADOS (mesmo offline, mesmo sem tracking, mesmo sem corrida
      // recente); franquia só os do próprio tenant. Fonte é o cadastro
      // (motoristas/passageiros), não a posição de tracking — nem motorista
      // nem passageiro têm coordenada de cadastro no schema, então a camada é
      // uma contagem real por franquia/status (nunca uma coordenada fabricada).
      if (layers.includes('motoristas-cadastrados')) camadas.motoristasCadastrados = await this.layerMotoristasCadastrados(tenantId);
      if (layers.includes('passageiros-cadastrados')) camadas.passageirosCadastrados = await this.layerPassageirosCadastrados(tenantId);

      this.metrics.recordHeatmapAggregation(fonte, (performance.now() - ta0) / 1000);
      return {
        points,
        franquias,
        totais: { ...totais, receita: +totais.receita.toFixed(2), regioesAtivas: franquias.length },
        diaMaisMovimentado,
        camadas,
        meta: { fonte, modo, janela: { de: diaInicio, ate: diaFim }, gapDiasAoVivo: gapDias, uniquesFonte: uniques.fonte, aproximado: uniques.fonte === 'soma-diaria' },
      };
    });

    const ms = performance.now() - t0;
    this.metrics.recordHeatmapRequest(modo, (value as any).meta.fonte, ms / 1000);
    this.metrics.recordHeatmapCacheOp(hit ? 'hit' : 'miss');
    return { ...(value as object), meta: { ...(value as any).meta, cacheHit: hit, ms: +ms.toFixed(1) } };
  }

  // ─────────────────────────── MODO 3 — comparativo ────────────────────────
  async getComparativo(params: { user: HeatmapRequester; tenantIds: string[]; dataInicial?: string; dataFinal?: string }) {
    if (!ADMIN_ROLES.includes(params.user.role)) {
      throw new ForbiddenException('O modo Comparativo é exclusivo de papéis Matriz.');
    }
    const ids = [...new Set((params.tenantIds || []).filter(Boolean))];
    if (ids.length < 2 || ids.length > 6) {
      throw new BadRequestException('Informe de 2 a 6 franquias para comparar.');
    }
    const hoje = HeatmapService.hoje();
    const diaInicio = HeatmapService.toDia(params.dataInicial, new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10))!;
    const diaFim = HeatmapService.toDia(params.dataFinal, hoje)!;

    const rawKey = `cmp:${ids.slice().sort().join('_')}:${diaInicio}_${diaFim}`;
    const { value, hit } = await this.cache.wrap(rawKey, async () => {
      const t0 = performance.now();
      // Cada franquia reusa o próprio getHeatmap (mesma agregação de snapshot,
      // mesmos totais DISTINCT-na-janela) — nada é recalculado à parte.
      const perTenant = await Promise.all(ids.map(async (id) => {
        const agg = await this.getHeatmap({ user: params.user, tenantIdParam: id, dataInicial: params.dataInicial, dataFinal: params.dataFinal }) as any;
        const f = agg.totais;
        return {
          tenantId: id,
          nome: agg.franquias[0]?.nome ?? 'Franquia',
          corridas: f.corridas,
          finalizadas: f.finalizadas,
          canceladas: f.canceladas,
          taxaCancelamento: f.corridas > 0 ? +((f.canceladas / f.corridas) * 100).toFixed(1) : 0,
          receita: f.receita,
          motoristas: f.motoristasEnvolvidos,
          passageiros: f.passageirosEnvolvidos,
          diaMaisMovimentado: agg.diaMaisMovimentado,
        };
      }));
      this.metrics.recordHeatmapAggregation('snapshot', (performance.now() - t0) / 1000);
      return { janela: { de: diaInicio, ate: diaFim }, franquias: perTenant, meta: { modo: 'comparativo' } };
    });
    this.metrics.recordHeatmapRequest('comparativo', 'snapshot', 0);
    this.metrics.recordHeatmapCacheOp(hit ? 'hit' : 'miss');
    return { ...(value as object), meta: { ...(value as any).meta, cacheHit: hit } };
  }

  private coarsenCells(celulas: { lat: number; lng: number; weight: number }[], grid: number): { lat: number; lng: number; weight: number }[] {
    const m = new Map<string, { lat: number; lng: number; weight: number }>();
    for (const c of celulas) {
      const l = Math.round(c.lat / grid) * grid;
      const g = Math.round(c.lng / grid) * grid;
      const k = `${l.toFixed(2)}|${g.toFixed(2)}`;
      const e = m.get(k) ?? { lat: +l.toFixed(2), lng: +g.toFixed(2), weight: 0 };
      e.weight += c.weight;
      m.set(k, e);
    }
    return [...m.values()];
  }

  // ─────────────────────────── camadas ────────────────────────────────────
  private gridCluster<T extends { lat: number; lng: number }>(itens: T[]): { lat: number; lng: number; count: number }[] {
    const buckets = new Map<string, { lat: number; lng: number; count: number }>();
    for (const it of itens) {
      if (!Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
      const cl = Math.round(it.lat / LAYER_CLUSTER_GRID) * LAYER_CLUSTER_GRID;
      const cg = Math.round(it.lng / LAYER_CLUSTER_GRID) * LAYER_CLUSTER_GRID;
      const key = `${cl.toFixed(3)}|${cg.toFixed(3)}`;
      const b = buckets.get(key) ?? { lat: +cl.toFixed(3), lng: +cg.toFixed(3), count: 0 };
      b.count++;
      buckets.set(key, b);
    }
    return [...buckets.values()].sort((a, b) => b.count - a.count);
  }

  // Achado 5 (Gate Final) — camada operacional real: 🟢 Disponível / 🟡 Em
  // Corrida / 🔵 Em Deslocamento / 🔴 Offline. Nunca fabrica coordenada — usa
  // exclusivamente posição real de tracking (mesma fonte de sempre, lookback
  // de 24h). "Offline" só aparece se teve posição registrada nas últimas 24h
  // (senão não há coordenada real para mostrar — não inventamos uma).
  private static readonly STATUS_DESLOCAMENTO = ['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU'];
  private static readonly STATUS_ANDAMENTO = ['EM_ANDAMENTO'];

  private async layerMotoristas(user: HeatmapRequester, tenantId: string | undefined, escopo: 'rede' | 'franquia') {
    const posicoes = await this.trackingService.getDriverPositions(user as any, tenantId);
    if (posicoes.length === 0) return { tipo: 'markers' as const, itens: [], total: 0, porStatusOperacional: {} };

    const ids = posicoes.map((p) => p.driverId);
    const statusAtivos = [...HeatmapService.STATUS_DESLOCAMENTO, ...HeatmapService.STATUS_ANDAMENTO];
    const linhas: { id: string; name: string; status: string; online_status: string | null; tenant_id: string; cidade: string | null; categoria: string | null; corrida_status: string | null }[] = await this.db.query(
      `SELECT m.id, m.name, m.status::text AS status, m.online_status::text AS online_status, m.tenant_id,
              t.city AS cidade,
              (SELECT sc.name FROM service_categories sc WHERE sc.id = m.service_category_id) AS categoria,
              ac.status AS corrida_status
       FROM motoristas m
       LEFT JOIN tenants t ON t.id = m.tenant_id
       LEFT JOIN LATERAL (
         SELECT c.status::text AS status
         FROM corridas c
         WHERE c.motorista_id = m.id AND c.status::text = ANY($2::text[])
         ORDER BY c.created_at DESC LIMIT 1
       ) ac ON true
       WHERE m.id = ANY($1::uuid[]) AND m.deleted_at IS NULL`,
      [ids, statusAtivos],
    );
    const meta = new Map(linhas.map((l) => [l.id, l]));
    const porStatusOperacional: Record<'DISPONIVEL' | 'EM_CORRIDA' | 'EM_DESLOCAMENTO' | 'OFFLINE', number> = {
      DISPONIVEL: 0, EM_CORRIDA: 0, EM_DESLOCAMENTO: 0, OFFLINE: 0,
    };
    const todos = posicoes.map((p) => {
      const m = meta.get(p.driverId);
      const statusOperacional = HeatmapService.STATUS_ANDAMENTO.includes(m?.corrida_status ?? '')
        ? 'EM_CORRIDA' as const
        : HeatmapService.STATUS_DESLOCAMENTO.includes(m?.corrida_status ?? '')
          ? 'EM_DESLOCAMENTO' as const
          : m?.online_status === 'ONLINE'
            ? 'DISPONIVEL' as const
            : 'OFFLINE' as const;
      return {
        lat: Number(p.lat), lng: Number(p.lng),
        nome: m?.name ?? 'Motorista', status: m?.status ?? null, statusOperacional,
        categoria: m?.categoria ?? null, cidade: m?.cidade ?? null, tenantId: m?.tenant_id ?? null,
      };
    }).filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng) && m.tenantId);
    for (const m of todos) porStatusOperacional[m.statusOperacional]++;

    this.metrics.recordHeatmapLayerMarkers('motoristas', escopo, todos.length);
    if (escopo === 'rede' || todos.length > LAYER_MARKER_MAX) {
      return { tipo: 'clusters' as const, clusters: this.gridCluster(todos), total: todos.length, porStatusOperacional };
    }
    return { tipo: 'markers' as const, itens: todos, total: todos.length, porStatusOperacional };
  }

  private async layerPassageiros(tenantId: string | undefined, diaInicio: string, diaFim: string, escopo: 'rede' | 'franquia') {
    // Passageiro no ponto de origem da corrida MAIS RECENTE dele na janela —
    // coordenada real, nunca fabricada. Tenant-escopado.
    const teto = escopo === 'rede' ? 200_000 : LAYER_MARKER_MAX + 1;
    const rows: { name: string; lat: string; lng: string; tenant_id: string; cidade: string | null }[] = await this.db.query(
      `SELECT DISTINCT ON (c.passageiro_id)
              p.name, c.origem_lat AS lat, c.origem_lng AS lng, c.tenant_id,
              t.city AS cidade
       FROM corridas c
       JOIN passageiros p ON p.id = c.passageiro_id
       LEFT JOIN tenants t ON t.id = c.tenant_id
       WHERE c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL
         AND c.created_at >= $1::date AND c.created_at < ($2::date + INTERVAL '1 day')
         AND ($3::uuid IS NULL OR c.tenant_id = $3)
       ORDER BY c.passageiro_id, c.created_at DESC
       LIMIT ${teto}`,
      [diaInicio, diaFim, tenantId ?? null],
    );
    const todos = rows.map((r) => ({
      lat: Number(r.lat), lng: Number(r.lng),
      nome: r.name, cidade: r.cidade, tenantId: r.tenant_id,
    }));
    this.metrics.recordHeatmapLayerMarkers('passageiros', escopo, todos.length);
    if (escopo === 'rede' || todos.length > LAYER_MARKER_MAX) {
      return { tipo: 'clusters' as const, clusters: this.gridCluster(todos), total: todos.length };
    }
    return { tipo: 'markers' as const, itens: todos, total: todos.length };
  }

  // Gate Final — cadastro completo (achados 6/7), nunca tracking. MASTER
  // (tenantId undefined) vê a rede inteira; franquia só o próprio tenant
  // (scope já resolvido em resolveHeatmapScope antes de chegar aqui).
  private async layerMotoristasCadastrados(tenantId: string | undefined) {
    const rows: { tenant_id: string; status: string; n: string }[] = await this.db.query(
      `SELECT m.tenant_id, m.status::text AS status, COUNT(*)::int AS n
       FROM motoristas m
       WHERE m.deleted_at IS NULL AND ($1::uuid IS NULL OR m.tenant_id = $1)
       GROUP BY m.tenant_id, m.status`,
      [tenantId ?? null],
    );
    return this.agruparCadastro(rows);
  }

  private async layerPassageirosCadastrados(tenantId: string | undefined) {
    const rows: { tenant_id: string; status: string; n: string }[] = await this.db.query(
      `SELECT p.tenant_id, p.status::text AS status, COUNT(*)::int AS n
       FROM passageiros p
       WHERE p.deleted_at IS NULL AND ($1::uuid IS NULL OR p.tenant_id = $1)
       GROUP BY p.tenant_id, p.status`,
      [tenantId ?? null],
    );
    return this.agruparCadastro(rows);
  }

  private agruparCadastro(rows: { tenant_id: string; status: string; n: string }[]) {
    const porTenant = new Map<string, { tenantId: string; total: number; porStatus: Record<string, number> }>();
    let total = 0;
    for (const r of rows) {
      const t = porTenant.get(r.tenant_id) ?? { tenantId: r.tenant_id, total: 0, porStatus: {} };
      const n = Number(r.n);
      t.total += n;
      t.porStatus[r.status] = (t.porStatus[r.status] ?? 0) + n;
      porTenant.set(r.tenant_id, t);
      total += n;
    }
    return { total, porFranquia: [...porTenant.values()].sort((a, b) => b.total - a.total) };
  }

  // ─────────────────────────── agregações ─────────────────────────────────
  // Escopo de FRANQUIA — sempre um único tenant, lê heatmap_snapshots (grade
  // fina). Nunca escala com o Nº de tenants da rede.
  private async aggSnapshot(tenantId: string, de: string, ate: string, status?: string): Promise<AggBase> {
    const col = status === 'FINALIZADA' ? 'corridas_finalizadas' : status === 'CANCELADA' ? 'corridas_canceladas' : 'corridas';
    const [celRows, totRows] = await Promise.all([
      this.db.query(
        `SELECT tenant_id, cell_lat::float8 AS lat, cell_lng::float8 AS lng, hora_referencia AS hora,
                SUM(${col})::int AS w,
                SUM(corridas)::int AS corridas, SUM(corridas_finalizadas)::int AS fin, SUM(corridas_canceladas)::int AS can
         FROM heatmap_snapshots
         WHERE hora_referencia <> -1 AND data_referencia BETWEEN $1::date AND $2::date AND tenant_id = $3
         GROUP BY tenant_id, cell_lat, cell_lng, hora_referencia`,
        [de, ate, tenantId],
      ),
      this.db.query(
        `SELECT tenant_id, data_referencia,
                SUM(corridas)::int AS corridas, SUM(corridas_finalizadas)::int AS fin,
                SUM(corridas_canceladas)::int AS can, SUM(receita)::float8 AS receita
         FROM heatmap_snapshots
         WHERE hora_referencia = -1 AND data_referencia BETWEEN $1::date AND $2::date AND tenant_id = $3
         GROUP BY tenant_id, data_referencia`,
        [de, ate, tenantId],
      ),
    ]);
    return this.buildAgg(celRows, totRows, status);
  }

  // Gate Final — escopo de REDE (Modo 1). Lê EXCLUSIVAMENTE
  // heatmap_network_snapshots (nunca heatmap_snapshots): células já colapsadas
  // entre tenants pelo engine (O(células de rede), não O(tenants × células)),
  // totais/centróide por tenant já pré-somados (O(tenants), sem tocar célula),
  // pico de hora por tenant idem. Custo independente do produto
  // tenants×células×horas por requisição — só cresce com dias × tenants/células.
  private async aggNetworkSnapshot(de: string, ate: string, status?: string): Promise<AggBase> {
    const col = status === 'FINALIZADA' ? 'corridas_finalizadas' : status === 'CANCELADA' ? 'corridas_canceladas' : 'corridas';
    const [celRows, totRows, horaRows] = await Promise.all([
      this.db.query(
        `SELECT cell_lat::float8 AS lat, cell_lng::float8 AS lng, SUM(${col})::int AS w
         FROM heatmap_network_snapshots
         WHERE tenant_id IS NULL AND cell_lat IS NOT NULL AND data_referencia BETWEEN $1::date AND $2::date
         GROUP BY cell_lat, cell_lng`,
        [de, ate],
      ),
      this.db.query(
        `SELECT tenant_id, data_referencia,
                corridas, corridas_finalizadas AS fin, corridas_canceladas AS can, receita::float8 AS receita,
                centro_lat_soma AS "latSoma", centro_lng_soma AS "lngSoma", centro_peso AS peso
         FROM heatmap_network_snapshots
         WHERE tenant_id IS NOT NULL AND hora_referencia = -1 AND data_referencia BETWEEN $1::date AND $2::date`,
        [de, ate],
      ),
      this.db.query(
        `SELECT tenant_id, hora_referencia AS hora, SUM(corridas)::int AS total
         FROM heatmap_network_snapshots
         WHERE tenant_id IS NOT NULL AND hora_referencia BETWEEN 0 AND 23 AND data_referencia BETWEEN $1::date AND $2::date
         GROUP BY tenant_id, hora_referencia`,
        [de, ate],
      ),
    ]);

    const map = new Map<string, AggFranquia>();
    const get = (tid: string) => {
      let f = map.get(tid);
      if (!f) { f = newAggFranquia(tid); map.set(tid, f); }
      return f;
    };
    const porDiaSemana = new Map<number, number>();

    for (const r of totRows as any[]) {
      const f = get(r.tenant_id);
      const corridas = status === 'FINALIZADA' ? Number(r.fin) : status === 'CANCELADA' ? Number(r.can) : Number(r.corridas);
      f.corridas += corridas;
      f.finalizadas += Number(r.fin);
      f.canceladas += Number(r.can);
      f.receita += Number(r.receita ?? 0);
      f.centroLatSoma += Number(r.latSoma ?? 0);
      f.centroLngSoma += Number(r.lngSoma ?? 0);
      f.centroPeso += Number(r.peso ?? 0);
      const dow = new Date(`${new Date(r.data_referencia).toISOString().slice(0, 10)}T12:00:00Z`).getUTCDay();
      const iso = dow === 0 ? 7 : dow;
      porDiaSemana.set(iso, (porDiaSemana.get(iso) ?? 0) + corridas);
    }
    for (const r of horaRows as any[]) {
      const f = map.get(r.tenant_id);
      if (f) f.porHora.set(Number(r.hora), (f.porHora.get(Number(r.hora)) ?? 0) + Number(r.total));
    }
    const celulas = (celRows as any[])
      .filter((r) => r.lat != null && r.lng != null && Number(r.w) > 0)
      .map((r) => ({ lat: Number(r.lat), lng: Number(r.lng), weight: Number(r.w) }));

    return { franquias: [...map.values()], celulas, porDiaSemana };
  }

  private async aggLive(tenantId: string | undefined, de: string, ate: string, status?: string): Promise<AggBase> {
    const statusFilter = status ? `AND c.status = $4` : '';
    const params: any[] = [de, ate, tenantId ?? null];
    if (status) params.push(status);
    const celRows = await this.db.query(
      `SELECT c.tenant_id,
              (ROUND((c.origem_lat / ${GRID_DEG})::numeric) * ${GRID_DEG})::float8 AS lat,
              (ROUND((c.origem_lng / ${GRID_DEG})::numeric) * ${GRID_DEG})::float8 AS lng,
              EXTRACT(HOUR FROM c.created_at)::int AS hora,
              COUNT(*)::int AS w,
              COUNT(*)::int AS corridas,
              COUNT(*) FILTER (WHERE c.status = 'FINALIZADA')::int AS fin,
              COUNT(*) FILTER (WHERE c.status = 'CANCELADA')::int AS can
       FROM corridas c
       WHERE c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL
         AND c.created_at >= $1::date AND c.created_at < ($2::date + INTERVAL '1 day')
         AND ($3::uuid IS NULL OR c.tenant_id = $3) ${statusFilter}
       GROUP BY c.tenant_id, 2, 3, 4`,
      params,
    );
    const totRows = await this.db.query(
      `SELECT c.tenant_id, c.created_at::date AS data_referencia,
              COUNT(*)::int AS corridas,
              COUNT(*) FILTER (WHERE c.status = 'FINALIZADA')::int AS fin,
              COUNT(*) FILTER (WHERE c.status = 'CANCELADA')::int AS can,
              COALESCE(SUM(c.valor_total) FILTER (WHERE c.status = 'FINALIZADA'), 0)::float8 AS receita
       FROM corridas c
       WHERE c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL
         AND c.created_at >= $1::date AND c.created_at < ($2::date + INTERVAL '1 day')
         AND ($3::uuid IS NULL OR c.tenant_id = $3) ${statusFilter}
       GROUP BY c.tenant_id, c.created_at::date`,
      params,
    );
    return this.buildAgg(celRows, totRows, status);
  }

  private buildAgg(celRows: any[], totRows: any[], status?: string): AggBase {
    const map = new Map<string, AggFranquia>();
    const get = (tid: string) => {
      let f = map.get(tid);
      if (!f) { f = newAggFranquia(tid); map.set(tid, f); }
      return f;
    };
    const celulas: { lat: number; lng: number; weight: number }[] = [];
    const cellMerge = new Map<string, { lat: number; lng: number; weight: number }>();
    const porDiaSemana = new Map<number, number>();

    for (const r of celRows) {
      const f = get(r.tenant_id);
      const w = Number(r.w);
      if (r.lat != null && r.lng != null && w > 0) {
        const key = `${r.lat}|${r.lng}`;
        const c = cellMerge.get(key) ?? { lat: Number(r.lat), lng: Number(r.lng), weight: 0 };
        c.weight += w;
        cellMerge.set(key, c);
        f.centroLatSoma += Number(r.lat) * w;
        f.centroLngSoma += Number(r.lng) * w;
        f.centroPeso += w;
      }
      // hora = -1 nas células de escopo REDE (colapsadas) — o pico de hora vem
      // de uma query dedicada em aggSnapshot.
      const hr = Number(r.hora);
      if (hr >= 0) f.porHora.set(hr, (f.porHora.get(hr) ?? 0) + Number(r.corridas));
    }
    for (const c of cellMerge.values()) celulas.push(c);

    for (const r of totRows) {
      const f = get(r.tenant_id);
      const corridas = status === 'FINALIZADA' ? Number(r.fin) : status === 'CANCELADA' ? Number(r.can) : Number(r.corridas);
      f.corridas += corridas;
      f.finalizadas += Number(r.fin);
      f.canceladas += Number(r.can);
      f.receita += Number(r.receita ?? 0);
      const dow = new Date(`${new Date(r.data_referencia).toISOString().slice(0, 10)}T12:00:00Z`).getUTCDay();
      const iso = dow === 0 ? 7 : dow;
      porDiaSemana.set(iso, (porDiaSemana.get(iso) ?? 0) + corridas);
    }

    return { franquias: [...map.values()], celulas, porDiaSemana };
  }

  // Gate Final — motoristas/passageiros ÚNICOS 100% de snapshot, ZERO
  // COUNT(DISTINCT) em runtime. A escolha da fonte depende da janela:
  //   janela padrão trailing (7/15/30/90 d terminando hoje) → heatmap_window_uniques
  //   janela de 1 dia                                        → heatmap_daily_uniques
  //   qualquer outra                                         → SUM(heatmap_daily_uniques)
  private static readonly JANELAS_PADRAO = [7, 15, 30, 90];

  private async uniquesJanela(
    tenantId: string | undefined, de: string, ate: string, hoje: string,
  ): Promise<{ porTenant: Map<string, { m: number; p: number }>; fonte: 'window' | 'daily' | 'soma-diaria' }> {
    const dias = HeatmapService.difDias(de, ate) + 1;
    const terminaHoje = Math.abs(HeatmapService.difDias(ate, hoje)) <= 1;
    const janelaPadrao = terminaHoje ? HeatmapService.JANELAS_PADRAO.find((j) => Math.abs(j - dias) <= 1) : undefined;

    if (janelaPadrao) {
      const rows: { tenant_id: string; m: string; p: string }[] = await this.db.query(
        `SELECT tenant_id, motoristas_unicos m, passageiros_unicos p
         FROM heatmap_window_uniques
         WHERE janela_dias = $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [janelaPadrao, tenantId ?? null],
      );
      return { porTenant: new Map(rows.map((r) => [r.tenant_id, { m: Number(r.m), p: Number(r.p) }])), fonte: 'window' };
    }

    if (dias === 1) {
      const rows: { tenant_id: string; m: string; p: string }[] = await this.db.query(
        `SELECT tenant_id, motoristas_unicos m, passageiros_unicos p
         FROM heatmap_daily_uniques
         WHERE dia = $1::date AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [de, tenantId ?? null],
      );
      return { porTenant: new Map(rows.map((r) => [r.tenant_id, { m: Number(r.m), p: Number(r.p) }])), fonte: 'daily' };
    }

    const rows: { tenant_id: string; m: string; p: string }[] = await this.db.query(
      `SELECT tenant_id, SUM(motoristas_unicos)::int m, SUM(passageiros_unicos)::int p
       FROM heatmap_daily_uniques
       WHERE dia BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR tenant_id = $3)
       GROUP BY tenant_id`,
      [de, ate, tenantId ?? null],
    );
    return { porTenant: new Map(rows.map((r) => [r.tenant_id, { m: Number(r.m), p: Number(r.p) }])), fonte: 'soma-diaria' };
  }

  async snapshotStatus() {
    const s = await this.engine.status();
    return { snapshot: s, cache: this.cache.status() };
  }
}

// ── tipos internos ────────────────────────────────────────────────────────
interface AggFranquia {
  tenantId: string;
  corridas: number; finalizadas: number; canceladas: number; receita: number;
  motoristasEnvolvidos: number; passageirosEnvolvidos: number;
  centroLatSoma: number; centroLngSoma: number; centroPeso: number;
  porHora: Map<number, number>;
}
interface AggBase {
  franquias: AggFranquia[];
  celulas: { lat: number; lng: number; weight: number }[];
  porDiaSemana: Map<number, number>;
}
function newAggFranquia(tenantId: string): AggFranquia {
  return { tenantId, corridas: 0, finalizadas: 0, canceladas: 0, receita: 0, motoristasEnvolvidos: 0, passageirosEnvolvidos: 0, centroLatSoma: 0, centroLngSoma: 0, centroPeso: 0, porHora: new Map() };
}
function emptyAgg(): AggBase {
  return { franquias: [], celulas: [], porDiaSemana: new Map() };
}
function mergeAgg(a: AggBase, b: AggBase): AggBase {
  const map = new Map<string, AggFranquia>();
  for (const f of [...a.franquias, ...b.franquias]) {
    const cur = map.get(f.tenantId);
    if (!cur) { map.set(f.tenantId, { ...f, porHora: new Map(f.porHora) }); continue; }
    cur.corridas += f.corridas; cur.finalizadas += f.finalizadas; cur.canceladas += f.canceladas; cur.receita += f.receita;
    cur.centroLatSoma += f.centroLatSoma; cur.centroLngSoma += f.centroLngSoma; cur.centroPeso += f.centroPeso;
    for (const [h, n] of f.porHora) cur.porHora.set(h, (cur.porHora.get(h) ?? 0) + n);
  }
  const cellMerge = new Map<string, { lat: number; lng: number; weight: number }>();
  for (const c of [...a.celulas, ...b.celulas]) {
    const key = `${c.lat}|${c.lng}`;
    const e = cellMerge.get(key) ?? { lat: c.lat, lng: c.lng, weight: 0 };
    e.weight += c.weight;
    cellMerge.set(key, e);
  }
  const porDiaSemana = new Map(a.porDiaSemana);
  for (const [d, n] of b.porDiaSemana) porDiaSemana.set(d, (porDiaSemana.get(d) ?? 0) + n);
  return { franquias: [...map.values()], celulas: [...cellMerge.values()], porDiaSemana };
}
