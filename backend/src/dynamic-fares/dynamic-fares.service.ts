import { executarComoRede } from '../common/rls/rls-context';
import { Injectable, NotFoundException, ForbiddenException, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Raw, Repository } from 'typeorm';
import {
  DynamicFareRule, DynamicFareStatus, DynamicFareApplication, DynamicFareChargeType,
  DynamicFareGeoScope, DynamicFareTenantConfig, DynamicFareCombineMode, DynamicFareTimeRange,
} from './entities/dynamic-fare-rule.entity';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto } from './dto/dynamic-fare-rule.dto';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { AuditLog } from '../audit-logs/entities/audit-log.entity';
import { Geofence, GeofenceStatus } from '../geofences/entities/geofence.entity';
import { MetricsService } from '../observability/metrics.service';
import { AuditLogsSealerService } from '../audit-logs/audit-logs-sealer.service';
// Achado 7 (Gate Tarifas Dinâmicas) — geometria ray-casting + haversine, sem
// PostGIS. Motor único e testado, extraído no Gate Cercas Geográficas.
import { pontoEmCerca } from '../common/geo/geo.util';

const DIA_POR_INDICE = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const CAMPOS_EDITAVEIS = ['nome', 'descricao', 'status', 'dias', 'horarios', 'aplicacao', 'categoriasIds', 'prioridade', 'geofenceIds', 'geoEscopo', 'demandaMinima'] as const;
type CampoEditavel = typeof CAMPOS_EDITAVEIS[number];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
function dentroDaJanela(minutoAtual: number, faixa: DynamicFareTimeRange): boolean {
  const inicio = toMinutes(faixa.horaInicio);
  const fim = toMinutes(faixa.horaFim);
  return inicio <= fim ? minutoAtual >= inicio && minutoAtual < fim : minutoAtual >= inicio || minutoAtual < fim;
}

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
  ip?: string;
}
function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}
function snapshot(r: DynamicFareRule) {
  return {
    nome: r.nome, descricao: r.descricao ?? null, status: r.status,
    dias: r.dias ?? [], horarios: r.horarios ?? [],
    aplicacao: r.aplicacao, categoriasIds: r.categoriasIds ?? [],
    prioridade: r.prioridade ?? 0, geofenceIds: r.geofenceIds ?? [], geoEscopo: r.geoEscopo ?? DynamicFareGeoScope.QUALQUER,
  };
}

export interface Ponto { lat: number; lng: number; }
export interface CalcularParams {
  tenantId: string;
  at?: Date;
  categoriaId?: string | null;
  origem?: Ponto | null;
  destino?: Ponto | null;
}
export interface AcrescimoResultado {
  /** soma dos componentes percentuais (%) */
  percentual: number;
  /** soma dos componentes fixos (R$) */
  fixo: number;
  regrasCarregadas: number;
  regrasAplicadas: number;
  modo: DynamicFareCombineMode;
  /** F2-12 — índice de demanda usado (só quando alguma regra depende de demanda). */
  indiceDemanda?: number | null;
}

// Achado 3/9 — cache curto do cálculo (bucket de minuto): o mesmo tenant/
// categoria/geo/minuto produz sempre o mesmo acréscimo. TTL 20s = teto de
// defasagem. Reduz a carga de banco no caminho quente sem afetar valor.
// Override por env só para harness de gate (DYNAMIC_FARE_CACHE_TTL_MS=0).
const CACHE_TTL_MS = Number(process.env.DYNAMIC_FARE_CACHE_TTL_MS ?? 20_000);

// Achado 9 — health-check periódico dos gauges de integridade. Tail-verify
// (custo O(n), n fixo) + reconciliação das corridas das últimas 24h. NÃO é a
// fonte da verdade contábil (isso é o fechamento de cada corrida) — é o sinal
// de alerta que o Prometheus raspa.
const HEALTH_INTERVAL_MS = 60_000;

// F2-12 — índice de demanda do tenant: pedidos aguardando motorista nos
// últimos DEMANDA_JANELA_MIN ÷ motoristas ONLINE (disponíveis). Recalculado no
// máximo a cada DEMANDA_CACHE_MS por tenant. Regra com `demandaMinima` só vale
// com índice >= o mínimo, e só para "agora" — o preço de um agendamento não
// depende da demanda de hoje (|at - agora| > DEMANDA_JANELA_MIN → não aplica).
const DEMANDA_JANELA_MIN = 15;
const DEMANDA_CACHE_MS = Number(process.env.DYNAMIC_FARE_DEMANDA_CACHE_MS ?? 60_000);

/** pedidos ÷ online; sem ninguém online e com pedido esperando = escassez total (Infinity). */
export function indiceDeDemanda(pedidosAguardando: number, motoristasOnline: number): number {
  if (motoristasOnline > 0) return pedidosAguardando / motoristasOnline;
  return pedidosAguardando > 0 ? Number.POSITIVE_INFINITY : 0;
}
const HEALTH_TAIL_ROWS = 500;

@Injectable()
export class DynamicFaresService implements OnModuleInit, OnModuleDestroy {
  private readonly cache = new Map<string, { at: number; value: AcrescimoResultado }>();
  private readonly demandaCache = new Map<string, { at: number; indice: number }>();
  private readonly logger = new Logger('DynamicFaresService');
  private healthTimer?: NodeJS.Timeout;

  constructor(
    @InjectRepository(DynamicFareRule)
    private readonly repo: Repository<DynamicFareRule>,
    @InjectRepository(DynamicFareTenantConfig)
    private readonly configRepo: Repository<DynamicFareTenantConfig>,
    @InjectRepository(Geofence)
    private readonly geofenceRepo: Repository<Geofence>,
    private readonly metrics: MetricsService,
    private readonly sealer: AuditLogsSealerService,
  ) {}

  onModuleInit(): void {
    // setInterval (não BullMQ): o health-check é SÓ leitura e idempotente — cada
    // réplica reporta o próprio gauge, que é o comportamento correto para o
    // Prometheus (cada réplica é um alvo de scrape). Sem efeito colateral a
    // deduplicar, ao contrário dos schedulers de dispatch/rollup.
    void executarComoRede('worker:dynamic-fares-health', () => this.pushHealthMetrics());
    // RLS Fase C: métrica de saúde da rede — bypass declarado.
    this.healthTimer = setInterval(() => void executarComoRede('worker:dynamic-fares-health', () => this.pushHealthMetrics()), HEALTH_INTERVAL_MS);
    this.healthTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.healthTimer) clearInterval(this.healthTimer);
  }

  // Achado 9 — alimenta dynamic_fare_hash_chain_ok e
  // dynamic_fare_financial_reconciliation_ok. Erros aqui nunca derrubam nada.
  async pushHealthMetrics(): Promise<void> {
    try {
      const [chain] = await this.repo.query('SELECT * FROM audit_logs_verify_chain_tail($1)', [HEALTH_TAIL_ROWS]);
      const chainOk = chain?.ok === true || chain?.ok === 't';
      this.metrics.setDynamicFareHashChainOk(chainOk);
      if (!chainOk) this.logger.error(`cadeia de auditoria com quebra na cauda (chain_pos ${chain?.first_bad_pos})`);
    } catch (e: any) {
      this.logger.warn(`health-check da cadeia de auditoria falhou: ${e?.message}`);
    }
    try {
      // Filtra por `finalizado_at` (não `updated_at`): é o carimbo do fechamento
      // e casa com `idx_corridas_status_finalizado (status, finalizado_at)` —
      // Index Scan de custo ~O(corridas das últimas 24h), não um Bitmap Heap Scan
      // sobre TODAS as corridas FINALIZADA da história (que numa rede nacional
      // são milhões e fariam este health-check de 60s varrer a tabela).
      const [rec] = await this.repo.query(`
        SELECT count(*)::int AS divergencias
        FROM corridas
        WHERE status = 'FINALIZADA'
          AND finalizado_at >= now() - interval '24 hours'
          AND abs(valor_total - (valor_motorista + comissao_plataforma)) >= 0.005
      `);
      const recOk = Number(rec?.divergencias ?? 0) === 0;
      this.metrics.setDynamicFareReconciliationOk(recOk);
      if (!recOk) this.logger.error(`reconciliação de tarifa dinâmica: ${rec.divergencias} corrida(s) das últimas 24h com valor_total ≠ motorista + comissão`);
    } catch (e: any) {
      this.logger.warn(`health-check de reconciliação falhou: ${e?.message}`);
    }
  }

  // ─────────────────────────── auditoria transacional (Achado 2) ────────────
  // A linha de auditoria é gravada na MESMA transação da mutação. Se a
  // auditoria falhar, a transação inteira reverte — nenhuma mutação existe sem
  // rastro. `chain_pos` + `prev_hash`/`row_hash` são preenchidos pelo trigger
  // (migr. 1700000141000), imune a inserção concorrente.
  private async auditar(
    em: EntityManager,
    action: string,
    rule: Pick<DynamicFareRule, 'id' | 'tenantId'>,
    requester: RequestingUser,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      const repo = em.getRepository(AuditLog);
      await repo.save(repo.create({
        tenantId: rule.tenantId ?? undefined,
        userId: requester.sub,
        action,
        resource: 'dynamic_fare_rules',
        resourceId: rule.id,
        ip: requester.ip,
        metadata,
      }));
    } catch (e) {
      this.metrics.incDynamicFareAuditFailure();
      throw e; // rollback da transação (Achado 2)
    }
  }

  private static readonly LIST_MAX = 100;

  // Achado 4 — keyset pagination. Sem cursor → 1ª página. `nextCursor` = base64
  // de (created_at ISO | id) da última linha; a próxima página busca linhas
  // ESTRITAMENTE anteriores nessa ordenação determinística. Nunca OFFSET.
  async list(tenantId?: string, opts: { limit?: number; cursor?: string } = {}): Promise<{ items: DynamicFareRule[]; nextCursor: string | null }> {
    const limit = Math.min(Math.max(1, opts.limit ?? DynamicFaresService.LIST_MAX), DynamicFaresService.LIST_MAX);
    const q = this.repo.createQueryBuilder('r')
      .orderBy('r.created_at', 'DESC').addOrderBy('r.id', 'DESC')
      .limit(limit + 1);
    if (tenantId) q.where('r.tenant_id = :tenantId', { tenantId });
    if (opts.cursor) {
      try {
        const [ca, id] = Buffer.from(opts.cursor, 'base64').toString('utf8').split('|');
        q.andWhere('(r.created_at, r.id) < (:ca, :id)', { ca, id });
      } catch { /* cursor inválido → 1ª página */ }
    }
    const rows = await q.getMany();
    const items = rows.slice(0, limit);
    const nextCursor = rows.length > limit && items.length
      ? Buffer.from(`${items[items.length - 1].createdAt.toISOString()}|${items[items.length - 1].id}`).toString('base64')
      : null;
    return { items, nextCursor };
  }

  async findOne(id: string, requester?: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
    if (requester) assertTenantAccess(rule.tenantId, requester);
    return rule;
  }

  // Transação da mutação + rastro de auditoria (Achado 2), depois cutuca o
  // selador para encadear o hash da linha recém-gravada em milissegundos
  // (a selagem em si é assíncrona — fora do caminho de escrita, Achado 3).
  private async txnComSelagem<T>(fn: (em: EntityManager) => Promise<T>): Promise<T> {
    const r = await this.repo.manager.transaction(fn);
    this.sealer.kick();
    return r;
  }

  // ─────────────────────────── CRUD (Achado 2 — tudo transacional) ──────────
  async create(tenantId: string, dto: CreateDynamicFareRuleDto, requester: RequestingUser): Promise<DynamicFareRule> {
    assertTenantAccess(tenantId, requester);
    const { tenantId: _ignore, ...campos } = dto;
    return this.txnComSelagem(async (em) => {
      const rr = em.getRepository(DynamicFareRule);
      const rule = await rr.save(rr.create({ ...this.normalizarHorarios(campos), tenantId }));
      await this.auditar(em, 'DYNAMIC_FARE_RULE_CREATED', rule, requester, { depois: snapshot(rule) });
      this.invalidarCache(tenantId);
      return rule;
    });
  }

  async update(id: string, dto: UpdateDynamicFareRuleDto, requester: RequestingUser): Promise<DynamicFareRule> {
    return this.txnComSelagem(async (em) => {
      const rr = em.getRepository(DynamicFareRule);
      const antesRule = await rr.findOne({ where: { id } });
      if (!antesRule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
      assertTenantAccess(antesRule.tenantId, requester);
      const antes = snapshot(antesRule);

      const patch: Partial<Record<CampoEditavel, unknown>> = {};
      for (const campo of CAMPOS_EDITAVEIS) {
        if ((dto as Record<string, unknown>)[campo] !== undefined) patch[campo] = (dto as Record<string, unknown>)[campo];
      }
      if (patch.horarios) patch.horarios = this.normalizarHorarios({ horarios: patch.horarios as DynamicFareTimeRange[] }).horarios;
      if (Object.keys(patch).length > 0) await rr.update(id, patch as Partial<DynamicFareRule>);

      const depoisRule = rr.merge(antesRule, patch as Partial<DynamicFareRule>, { updatedAt: new Date() });
      const depois = snapshot(depoisRule);
      const camposAlterados = Object.keys(patch).filter(
        (k) => JSON.stringify((antes as Record<string, unknown>)[k]) !== JSON.stringify((depois as Record<string, unknown>)[k]),
      );
      await this.auditar(em, 'DYNAMIC_FARE_RULE_UPDATED', depoisRule, requester, { camposAlterados, antes, depois });
      this.invalidarCache(antesRule.tenantId);
      return depoisRule;
    });
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    return this.txnComSelagem(async (em) => {
      const rr = em.getRepository(DynamicFareRule);
      const rule = await rr.findOne({ where: { id } });
      if (!rule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
      assertTenantAccess(rule.tenantId, requester);
      await rr.delete(id);
      await this.auditar(em, 'DYNAMIC_FARE_RULE_DELETED', rule, requester, { antes: snapshot(rule) });
      this.invalidarCache(rule.tenantId);
    });
  }

  async toggleActive(id: string, requester: RequestingUser): Promise<DynamicFareRule> {
    return this.txnComSelagem(async (em) => {
      const rr = em.getRepository(DynamicFareRule);
      const rule = await rr.findOne({ where: { id } });
      if (!rule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
      assertTenantAccess(rule.tenantId, requester);
      const de = rule.status; // rr.merge() abaixo muta `rule` in-place — capturar antes
      const status = de === DynamicFareStatus.ATIVO ? DynamicFareStatus.INATIVO : DynamicFareStatus.ATIVO;
      await rr.update(id, { status });
      const atualizada = rr.merge(rule, { status, updatedAt: new Date() });
      await this.auditar(em, 'DYNAMIC_FARE_RULE_TOGGLED', atualizada, requester, { de, para: status });
      this.invalidarCache(rule.tenantId);
      return atualizada;
    });
  }

  async duplicate(id: string, requester: RequestingUser): Promise<DynamicFareRule> {
    return this.txnComSelagem(async (em) => {
      const rr = em.getRepository(DynamicFareRule);
      const original = await rr.findOne({ where: { id } });
      if (!original) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
      assertTenantAccess(original.tenantId, requester);
      const copia = await rr.save(rr.create({
        ...original, id: undefined,
        nome: `${original.nome} • Cópia`,
        status: DynamicFareStatus.INATIVO,
        createdAt: undefined, updatedAt: undefined,
      }));
      await this.auditar(em, 'DYNAMIC_FARE_RULE_DUPLICATED', copia, requester, { origemId: original.id, depois: snapshot(copia) });
      this.invalidarCache(original.tenantId);
      return copia;
    });
  }

  // Preenche defaults de tipo/valorFixo pra cada faixa (Achado 6).
  private normalizarHorarios<T extends { horarios?: DynamicFareTimeRange[] }>(campos: T): T {
    if (!Array.isArray(campos.horarios)) return campos;
    return {
      ...campos,
      horarios: campos.horarios.map((h) => ({
        ...h,
        tipo: h.tipo ?? DynamicFareChargeType.PERCENTUAL,
        valorFixo: Number(h.valorFixo ?? 0),
      })),
    };
  }

  // ─────────────────────────── config de combinação (Achado 5) ─────────────
  async getConfig(tenantId: string): Promise<DynamicFareTenantConfig> {
    const c = await this.configRepo.findOne({ where: { tenantId } });
    return c ?? this.configRepo.create({ tenantId, modoCombinacao: DynamicFareCombineMode.SOMA });
  }
  async setConfig(tenantId: string, modo: DynamicFareCombineMode, requester: RequestingUser): Promise<DynamicFareTenantConfig> {
    assertTenantAccess(tenantId, requester);
    return this.txnComSelagem(async (em) => {
      const cr = em.getRepository(DynamicFareTenantConfig);
      const existente = await cr.findOne({ where: { tenantId } });
      const saved = existente
        ? (await cr.update(existente.id, { modoCombinacao: modo }), await cr.findOne({ where: { id: existente.id } }))!
        : await cr.save(cr.create({ tenantId, modoCombinacao: modo }));
      await this.auditar(em, 'DYNAMIC_FARE_CONFIG_UPDATED', { id: saved.id, tenantId }, requester, { modoCombinacao: modo });
      this.invalidarCache(tenantId);
      return saved;
    });
  }

  // ─────────────────────────── MOTOR (Achados 5/6/7/8/9) ────────────────────
  /**
   * Cálculo único e reutilizável do acréscimo de tarifa dinâmica.
   * Retorna componentes percentual (%) e fixo (R$) separados; o chamador
   * (PricingEngine) aplica: `(base * (1 + %/100)) + fixo`.
   */
  async calcular(params: CalcularParams): Promise<AcrescimoResultado> {
    const at = params.at ?? new Date();
    const diaAtual = DIA_POR_INDICE[at.getDay()];
    const minutoAtual = at.getHours() * 60 + at.getMinutes();
    const bucket = Math.floor(at.getTime() / 60_000);
    const geoKey = params.origem || params.destino
      ? `${params.origem?.lat.toFixed(4)},${params.origem?.lng.toFixed(4)}|${params.destino?.lat.toFixed(4)},${params.destino?.lng.toFixed(4)}`
      : '';
    const cacheKey = `${params.tenantId}|${params.categoriaId ?? ''}|${bucket}|${geoKey}`;

    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      this.metrics.incDynamicFareCacheOp('hit');
      return cached.value;
    }
    this.metrics.incDynamicFareCacheOp('miss');

    const fim = this.metrics.startDynamicFareCalc();
    try {
      const aplicacoes = params.categoriaId
        ? [DynamicFareApplication.TODAS, DynamicFareApplication.ESPECIFICAS]
        : [DynamicFareApplication.TODAS];
      const regras = await this.repo.find({
        select: {
          id: true, aplicacao: true, dias: true, horarios: true, categoriasIds: true,
          prioridade: true, geofenceIds: true, geoEscopo: true, demandaMinima: true,
        },
        where: {
          tenantId: params.tenantId,
          status: DynamicFareStatus.ATIVO,
          aplicacao: In(aplicacoes),
          dias: Raw((alias) => `${alias} @> :dia`, { dia: JSON.stringify([diaAtual]) }),
        },
      });
      this.metrics.observeDynamicFareRulesLoaded(regras.length);

      // pré-carrega as cercas de TODAS as regras geo (1 query, sem N+1)
      const geoIds = [...new Set(regras.flatMap((r) => (r.geoEscopo !== DynamicFareGeoScope.QUALQUER ? r.geofenceIds ?? [] : [])))];
      const cercas = geoIds.length
        ? new Map((await this.geofenceRepo.find({ where: { id: In(geoIds), status: GeofenceStatus.ATIVA } })).map((g) => [g.id, g]))
        : new Map<string, Geofence>();

      // F2-12 — índice de demanda só é consultado se alguma regra depende dele.
      const dependeDeDemanda = regras.some((r) => r.demandaMinima != null);
      const agoraOuQuase = Math.abs(at.getTime() - Date.now()) <= DEMANDA_JANELA_MIN * 60_000;
      const indiceDemanda = dependeDeDemanda && agoraOuQuase ? await this.indiceDemanda(params.tenantId) : null;

      // regras que casam dia/categoria/janela/geo/demanda → { prioridade, percentual, fixo }
      const casadas: { prioridade: number; percentual: number; fixo: number }[] = [];
      for (const regra of regras) {
        if (regra.aplicacao === DynamicFareApplication.ESPECIFICAS && !regra.categoriasIds?.includes(params.categoriaId as string)) continue;
        if (!regra.dias.includes(diaAtual)) continue;
        if (!this.geoAplica(regra, cercas, params)) continue;
        if (regra.demandaMinima != null && !(indiceDemanda != null && indiceDemanda >= Number(regra.demandaMinima))) continue;

        let pct = 0; let fix = 0; let casouFaixa = false;
        for (const faixa of regra.horarios || []) {
          if (!dentroDaJanela(minutoAtual, faixa)) continue;
          casouFaixa = true;
          const tipo = faixa.tipo ?? DynamicFareChargeType.PERCENTUAL;
          if (tipo === DynamicFareChargeType.PERCENTUAL || tipo === DynamicFareChargeType.MISTO) pct += Number(faixa.percentual) || 0;
          if (tipo === DynamicFareChargeType.FIXO || tipo === DynamicFareChargeType.MISTO) fix += Number(faixa.valorFixo) || 0;
        }
        if (casouFaixa) casadas.push({ prioridade: regra.prioridade ?? 0, percentual: pct, fixo: fix });
      }
      this.metrics.observeDynamicFareMatches(casadas.length);

      const modo = (await this.getConfig(params.tenantId)).modoCombinacao;
      let selecionadas = casadas;
      if (modo === DynamicFareCombineMode.PRIORIDADE && casadas.length) {
        const maxP = Math.max(...casadas.map((c) => c.prioridade));
        selecionadas = casadas.filter((c) => c.prioridade === maxP);
      }
      const percentual = +selecionadas.reduce((s, c) => s + c.percentual, 0).toFixed(4);
      const fixo = +selecionadas.reduce((s, c) => s + c.fixo, 0).toFixed(2);

      const resultado: AcrescimoResultado = {
        percentual, fixo,
        regrasCarregadas: regras.length,
        regrasAplicadas: selecionadas.length,
        modo,
        ...(dependeDeDemanda ? { indiceDemanda } : {}),
      };
      this.cache.set(cacheKey, { at: Date.now(), value: resultado });
      if (this.cache.size > 5000) this.podarCache();
      return resultado;
    } finally {
      fim();
    }
  }

  /** F2-12 — pedidos aguardando motorista ÷ motoristas ONLINE do tenant (cache curto). */
  async indiceDemanda(tenantId: string): Promise<number> {
    const hit = this.demandaCache.get(tenantId);
    if (hit && Date.now() - hit.at < DEMANDA_CACHE_MS) return hit.indice;
    const [linha] = await this.repo.manager.query(
      `SELECT
         (SELECT count(*) FROM corridas
           WHERE tenant_id = $1 AND status IN ('SOLICITADA', 'BUSCANDO_MOTORISTA')
             AND created_at >= now() - make_interval(mins => $2)) AS pedidos,
         (SELECT count(*) FROM motoristas WHERE tenant_id = $1 AND online_status = 'ONLINE') AS online`,
      [tenantId, DEMANDA_JANELA_MIN],
    ) as { pedidos: string | number; online: string | number }[];
    const indice = indiceDeDemanda(Number(linha?.pedidos ?? 0), Number(linha?.online ?? 0));
    this.demandaCache.set(tenantId, { at: Date.now(), indice });
    return indice;
  }

  // Back-compat — callers antigos que só querem o percentual.
  async calcularAcrescimoTotal(tenantId: string, at: Date = new Date(), categoriaId?: string | null): Promise<number> {
    return (await this.calcular({ tenantId, at, categoriaId })).percentual;
  }

  private geoAplica(regra: Pick<DynamicFareRule, 'geoEscopo' | 'geofenceIds'>, cercas: Map<string, Geofence>, params: CalcularParams): boolean {
    if (regra.geoEscopo === DynamicFareGeoScope.QUALQUER) return true;
    const gs = (regra.geofenceIds ?? []).map((id) => cercas.get(id)).filter(Boolean) as Geofence[];
    if (gs.length === 0) return false; // regra geo sem cerca resolvível → não aplica (não inventa cobertura)
    const origemDentro = gs.some((g) => pontoEmCerca(params.origem, g));
    const destinoDentro = gs.some((g) => pontoEmCerca(params.destino, g));
    switch (regra.geoEscopo) {
      case DynamicFareGeoScope.ORIGEM: return origemDentro;
      case DynamicFareGeoScope.DESTINO: return destinoDentro;
      case DynamicFareGeoScope.ORIGEM_OU_DESTINO: return origemDentro || destinoDentro;
      default: return true;
    }
  }

  private invalidarCache(tenantId: string): void {
    for (const k of this.cache.keys()) if (k.startsWith(`${tenantId}|`)) this.cache.delete(k);
  }
  private podarCache(): void {
    const agora = Date.now();
    for (const [k, v] of this.cache) if (agora - v.at > CACHE_TTL_MS) this.cache.delete(k);
  }
}
