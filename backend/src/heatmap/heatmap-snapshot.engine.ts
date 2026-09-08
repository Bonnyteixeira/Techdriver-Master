import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HeatmapSnapshot } from './entities/heatmap-snapshot.entity';

// Grade fixa da célula do mapa de calor, em graus. 0,05° ≈ 5,5 km — resolução
// de bairro/região sem explodir o nº de linhas: uma metrópole de 60 km ocupa
// ~120 células, uma cidade média ~10. Alterar isto exige um backfill completo.
export const GRID_DEG = 0.05;

// Gate Final — grade da célula de REDE em heatmap_network_snapshots. Mesma
// resolução que o Modo 1 já usava só como pós-processamento em JS
// (HeatmapService.coarsenCells); aqui é irrelevante para o custo de escrita
// (é 1× por dia) e não precisa ser igual a GRID_DEG.
const NETWORK_ROLLUP_LOCK_PREFIX = 'heat-rede';

const STATUS_EM_ANDAMENTO = ['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO'];

// Filtro de um dia sobre corridas.created_at (timestamp sem tz, hora local do
// banco — mesma semântica do rollup de Analytics).
const DIA = `c.created_at >= $1::date AND c.created_at < ($1::date + INTERVAL '1 day')`;
const COORDS = `c.origem_lat IS NOT NULL AND c.origem_lng IS NOT NULL`;
const TENANT = `($2::uuid IS NULL OR c.tenant_id = $2)`;

export interface ReconResult {
  ok: boolean;
  dia: string;
  divergencias: Record<string, { snapshot: number; fonte: number }>;
}

@Injectable()
export class HeatmapSnapshotEngine {
  private readonly logger = new Logger('HeatmapSnapshotEngine');

  constructor(
    @InjectRepository(HeatmapSnapshot)
    private readonly repo: Repository<HeatmapSnapshot>,
  ) {}

  private get db() {
    return this.repo.manager;
  }

  // Tenants com corrida georreferenciada num dia — a lista sobre a qual o
  // recompute do dia inteiro faz fan-out.
  private async tenantsDoDia(dia: string): Promise<string[]> {
    const rows: { tenant_id: string }[] = await this.db.query(
      `SELECT DISTINCT tenant_id FROM corridas
       WHERE created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')
         AND origem_lat IS NOT NULL AND origem_lng IS NOT NULL`,
      [dia],
    );
    return rows.map((r) => r.tenant_id).filter(Boolean);
  }

  private static readonly LOTE_TENANTS = 20;
  private static readonly LOTE_CONC = 4;

  /**
   * Recomputa UM dia. `tenantId` dado → recompute atômico de um tenant.
   * `tenantId` omitido → fan-out por LOTES de tenants (LOTE_TENANTS por
   * transação, LOTE_CONC lotes em paralelo). Escala para milhares de
   * franquias: 5000 tenants ÷ 20 = 250 transações/dia, cada uma sobre uma
   * fatia pequena — nenhuma query cruza o `query_timeout` do driver.
   * Idempotente e seguro sob concorrência (cron × novas corridas).
   */
  async recomputarDia(dia: string, tenantId?: string): Promise<{ celulas: number; totais: number }> {
    const tenants = tenantId ? [tenantId] : await this.tenantsDoDia(dia);
    if (!tenantId) {
      // limpa órfãos de tenants que ficaram sem corrida georreferenciada no dia
      await this.db.query(
        `DELETE FROM heatmap_snapshots WHERE data_referencia = $1::date${tenants.length ? ` AND tenant_id <> ALL($2::uuid[])` : ''}`,
        tenants.length ? [dia, tenants] : [dia],
      );
      await this.db.query(
        `DELETE FROM heatmap_daily_uniques WHERE dia = $1::date${tenants.length ? ` AND tenant_id <> ALL($2::uuid[])` : ''}`,
        tenants.length ? [dia, tenants] : [dia],
      );
    }

    let celulas = 0; let totais = 0;
    const lotes: string[][] = [];
    for (let i = 0; i < tenants.length; i += HeatmapSnapshotEngine.LOTE_TENANTS) {
      lotes.push(tenants.slice(i, i + HeatmapSnapshotEngine.LOTE_TENANTS));
    }
    for (let i = 0; i < lotes.length; i += HeatmapSnapshotEngine.LOTE_CONC) {
      const grupo = lotes.slice(i, i + HeatmapSnapshotEngine.LOTE_CONC);
      const res = await Promise.all(grupo.map((lote) => this.recomputarDiaLote(dia, lote)));
      for (const r of res) { celulas += r.celulas; totais += r.totais; }
    }
    if (!tenantId) {
      await this.recomputarRede(dia);
      await this.db.query(`UPDATE heatmap_snapshot_meta SET ultimo_dia = GREATEST(COALESCE(ultimo_dia, $1::date), $1::date) WHERE id = 1`, [dia]);
    }
    return { celulas, totais };
  }

  /**
   * Gate Final — rollup DIÁRIO de heatmap_snapshots pra heatmap_network_snapshots,
   * colapsado por tenant. É o que tira o Modo 1 (Rede Completa) do caminho
   * O(tenants × células × horas) em runtime: este método paga esse custo 1×/dia
   * em background; o endpoint nunca mais toca heatmap_snapshots em escopo de
   * rede. Só roda no recompute de dia INTEIRO (nunca no de um tenant isolado),
   * mesma condição que já limpa órfãos acima — um recompute de um único tenant
   * não muda o dia mais recente da rede o suficiente pra justificar o
   * refazer o rollup inteiro; o cron de `recomputarRecentes`/backfill sempre
   * passa por aqui de qualquer forma (D-1/D-2/hoje, todo dia).
   */
  private async recomputarRede(dia: string): Promise<void> {
    await this.db.transaction(async (m) => {
      await m.query(`SET LOCAL statement_timeout = '300s'`);
      await m.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`${NETWORK_ROLLUP_LOCK_PREFIX}-${dia}`]);
      await m.query(`DELETE FROM heatmap_network_snapshots WHERE data_referencia = $1::date`, [dia]);

      // A) célula de rede — colapsada entre tenants, hora a hora.
      await m.query(
        `INSERT INTO heatmap_network_snapshots
           (tenant_id, cell_lat, cell_lng, data_referencia, hora_referencia,
            corridas, corridas_finalizadas, corridas_canceladas, receita, created_at, updated_at)
         SELECT NULL, cell_lat, cell_lng, $1::date, hora_referencia,
                SUM(corridas)::int, SUM(corridas_finalizadas)::int, SUM(corridas_canceladas)::int, 0,
                now(), now()
         FROM heatmap_snapshots
         WHERE data_referencia = $1::date AND hora_referencia <> -1 AND cell_lat IS NOT NULL
         GROUP BY cell_lat, cell_lng, hora_referencia`,
        [dia],
      );

      // B) total de rede do dia — regiões ativas = tenants com corrida georreferenciada.
      await m.query(
        `INSERT INTO heatmap_network_snapshots
           (tenant_id, cell_lat, cell_lng, data_referencia, hora_referencia,
            corridas, corridas_finalizadas, corridas_canceladas, receita, regioes_ativas, created_at, updated_at)
         SELECT NULL, NULL, NULL, $1::date, -1,
                COALESCE(SUM(corridas),0)::int, COALESCE(SUM(corridas_finalizadas),0)::int, COALESCE(SUM(corridas_canceladas),0)::int,
                COALESCE(SUM(receita),0), COUNT(DISTINCT tenant_id)::int, now(), now()
         FROM heatmap_snapshots
         WHERE data_referencia = $1::date AND hora_referencia = -1`,
        [dia],
      );

      // C) total por tenant — cópia da linha de total + centróide ponderado do
      // dia pré-somado (SUM(lat*peso)/SUM(lng*peso)/SUM(peso); o merge exato de
      // vários dias é feito no service somando estes 3 componentes, igual ao
      // mergeAgg já usado em escopo de franquia — nunca perde precisão).
      await m.query(
        `INSERT INTO heatmap_network_snapshots
           (tenant_id, cell_lat, cell_lng, data_referencia, hora_referencia,
            corridas, corridas_finalizadas, corridas_canceladas, receita,
            centro_lat_soma, centro_lng_soma, centro_peso, created_at, updated_at)
         SELECT s.tenant_id, NULL, NULL, $1::date, -1,
                s.corridas, s.corridas_finalizadas, s.corridas_canceladas, s.receita,
                COALESCE(c.lat_soma, 0), COALESCE(c.lng_soma, 0), COALESCE(c.peso, 0),
                now(), now()
         FROM heatmap_snapshots s
         LEFT JOIN (
           SELECT tenant_id,
                  SUM(cell_lat::float8 * corridas)::double precision AS lat_soma,
                  SUM(cell_lng::float8 * corridas)::double precision AS lng_soma,
                  SUM(corridas)::int AS peso
           FROM heatmap_snapshots
           WHERE data_referencia = $1::date AND hora_referencia <> -1 AND cell_lat IS NOT NULL
           GROUP BY tenant_id
         ) c ON c.tenant_id = s.tenant_id
         WHERE s.data_referencia = $1::date AND s.hora_referencia = -1`,
        [dia],
      );

      // D) hora por tenant — pico de horário por franquia sem escanear célula.
      await m.query(
        `INSERT INTO heatmap_network_snapshots
           (tenant_id, cell_lat, cell_lng, data_referencia, hora_referencia,
            corridas, corridas_finalizadas, corridas_canceladas, receita, created_at, updated_at)
         SELECT tenant_id, NULL, NULL, $1::date, hora_referencia,
                SUM(corridas)::int, SUM(corridas_finalizadas)::int, SUM(corridas_canceladas)::int, 0,
                now(), now()
         FROM heatmap_snapshots
         WHERE data_referencia = $1::date AND hora_referencia <> -1
         GROUP BY tenant_id, hora_referencia`,
        [dia],
      );
    });
  }

  /**
   * Reconciliação forense do rollup de rede: o total de rede do dia (linha B)
   * tem de bater ao centavo com a agregação ao vivo de `corridas` pra TODA a
   * rede (mesmo filtro: com coordenada) — não com heatmap_snapshots, com a
   * fonte primária, igual reconciliar().
   */
  async reconciliarRede(dia: string): Promise<ReconResult> {
    const snap = await this.db.query(
      `SELECT COALESCE(SUM(corridas),0)::int c, COALESCE(SUM(corridas_finalizadas),0)::int f,
              COALESCE(SUM(corridas_canceladas),0)::int x, COALESCE(SUM(receita),0)::numeric r
       FROM heatmap_network_snapshots WHERE data_referencia = $1::date AND tenant_id IS NULL AND hora_referencia = -1`,
      [dia],
    );
    const live = await this.db.query(
      `SELECT COUNT(*)::int c,
              COUNT(*) FILTER (WHERE status = 'FINALIZADA')::int f,
              COUNT(*) FILTER (WHERE status = 'CANCELADA')::int x,
              COALESCE(SUM(valor_total) FILTER (WHERE status = 'FINALIZADA'),0)::numeric r
       FROM corridas c
       WHERE ${DIA} AND ${COORDS}`,
      [dia],
    );
    const s = snap[0] ?? {};
    const l = live[0] ?? {};
    const divergencias: ReconResult['divergencias'] = {};
    const cmp = (k: string, a: number, b: number) => {
      if (Math.abs(Number(a) - Number(b)) > 0.01) divergencias[k] = { snapshot: Number(a), fonte: Number(b) };
    };
    cmp('corridas', s.c, l.c);
    cmp('finalizadas', s.f, l.f);
    cmp('canceladas', s.x, l.x);
    cmp('receita', s.r, l.r);
    return { ok: Object.keys(divergencias).length === 0, dia, divergencias };
  }

  /** Recompute atômico de UM LOTE de tenants para UM dia (DELETE + INSERTs escopados a ANY($ids)). */
  private async recomputarDiaLote(dia: string, ids: string[]): Promise<{ celulas: number; totais: number }> {
    if (ids.length === 0) return { celulas: 0, totais: 0 };
    const P = [dia, ids, STATUS_EM_ANDAMENTO];
    const TEN = `c.tenant_id = ANY($2::uuid[])`;
    return this.db.transaction(async (m) => {
      await m.query(`SET LOCAL statement_timeout = '180s'`);
      await m.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`heat-${dia}-${ids[0]}`]);
      await m.query(`DELETE FROM heatmap_snapshots WHERE data_referencia = $1::date AND tenant_id = ANY($2::uuid[])`, [dia, ids]);

      const cel = await m.query(
        `INSERT INTO heatmap_snapshots
           (tenant_id, cell_lat, cell_lng, data_referencia, hora_referencia,
            corridas, corridas_finalizadas, corridas_canceladas, corridas_em_andamento,
            motoristas, passageiros, receita, created_at, updated_at)
         SELECT c.tenant_id,
           ROUND((c.origem_lat / ${GRID_DEG})::numeric) * ${GRID_DEG},
           ROUND((c.origem_lng / ${GRID_DEG})::numeric) * ${GRID_DEG},
           $1::date, EXTRACT(HOUR FROM c.created_at)::smallint,
           COUNT(*)::int,
           COUNT(*) FILTER (WHERE c.status = 'FINALIZADA')::int,
           COUNT(*) FILTER (WHERE c.status = 'CANCELADA')::int,
           COUNT(*) FILTER (WHERE c.status::text = ANY($3::text[]))::int,
           COUNT(DISTINCT c.motorista_id)::int, COUNT(DISTINCT c.passageiro_id)::int,
           COALESCE(SUM(c.valor_total) FILTER (WHERE c.status = 'FINALIZADA'), 0),
           now(), now()
         FROM corridas c
         WHERE ${DIA} AND ${COORDS} AND ${TEN}
         GROUP BY c.tenant_id, 2, 3, 5`,
        P,
      );

      const tot = await m.query(
        `INSERT INTO heatmap_snapshots
           (tenant_id, cell_lat, cell_lng, data_referencia, hora_referencia,
            corridas, corridas_finalizadas, corridas_canceladas, corridas_em_andamento,
            motoristas, passageiros, receita, created_at, updated_at)
         SELECT c.tenant_id, NULL, NULL, $1::date, -1,
           COUNT(*)::int,
           COUNT(*) FILTER (WHERE c.status = 'FINALIZADA')::int,
           COUNT(*) FILTER (WHERE c.status = 'CANCELADA')::int,
           COUNT(*) FILTER (WHERE c.status::text = ANY($3::text[]))::int,
           COUNT(DISTINCT c.motorista_id)::int, COUNT(DISTINCT c.passageiro_id)::int,
           COALESCE(SUM(c.valor_total) FILTER (WHERE c.status = 'FINALIZADA'), 0),
           now(), now()
         FROM corridas c
         WHERE ${DIA} AND ${COORDS} AND ${TEN}
         GROUP BY c.tenant_id`,
        P,
      );

      // Gate Final — DISTINCT diário materializado no engine (nunca runtime).
      await m.query(`DELETE FROM heatmap_daily_uniques WHERE dia = $1::date AND tenant_id = ANY($2::uuid[])`, [dia, ids]);
      await m.query(
        `INSERT INTO heatmap_daily_uniques (tenant_id, dia, motoristas_unicos, passageiros_unicos, corridas, updated_at)
         SELECT c.tenant_id, $1::date,
                COUNT(DISTINCT c.motorista_id)::int, COUNT(DISTINCT c.passageiro_id)::int, COUNT(*)::int, now()
         FROM corridas c
         WHERE ${DIA} AND ${COORDS} AND c.tenant_id = ANY($2::uuid[])
         GROUP BY c.tenant_id`,
        [dia, ids],
      );

      return { celulas: cel[1] ?? 0, totais: tot[1] ?? 0 };
    });
  }

  // Gate Final — DISTINCT exato das janelas móveis trailing padrão da UI,
  // calculado 1×/dia (alvo do cron), fan-out por tenant. Cada query é um scan
  // de no máx. 90 dias de UM tenant (índice idx_corridas_tenant_status_created)
  // — nunca a rede inteira, nunca em runtime.
  static readonly JANELAS_UNIQUES = [7, 15, 30, 90] as const;

  async recomputarWindowUniques(tenantId?: string): Promise<number> {
    const tenants = tenantId ? [tenantId] : await this.tenantsRecentes(90);
    const CONC = 4;
    let n = 0;
    for (let i = 0; i < tenants.length; i += CONC) {
      const lote = tenants.slice(i, i + CONC);
      // Gate Final — achado real de robustez: um tenant fora da curva (ex.:
      // muitas corridas no período) pode estourar o query_timeout do pool
      // (DB_QUERY_TIMEOUT_MS, client-side, sobrevive a qualquer SET LOCAL
      // statement_timeout). Antes disso derrubava o job de backfill/cron
      // INTEIRO da rede (attempts:0, sem retry) por causa de UM tenant — o
      // resto da rede fica sem window_uniques atualizado por um outlier
      // isolado. Agora isola a falha por tenant: loga e segue os demais.
      const resultados = await Promise.allSettled(lote.map((t) => this.recomputarWindowUniquesTenant(t)));
      resultados.forEach((r, idx) => {
        if (r.status === 'rejected') {
          this.logger.error(`recomputarWindowUniques: tenant ${lote[idx]} falhou (isolado, seguindo os demais): ${r.reason}`);
        }
      });
      n += lote.length;
    }
    return n;
  }

  private async recomputarWindowUniquesTenant(tenantId: string): Promise<void> {
    // UM scan dos últimos 90 dias do tenant; 8 agregados DISTINCT com FILTER
    // por janela. Roda no engine (1×/dia), nunca em runtime.
    const rows = await this.db.query(
      `SELECT
         COUNT(DISTINCT motorista_id)  FILTER (WHERE created_at >= now() - interval '7 days')::int  m7,
         COUNT(DISTINCT passageiro_id) FILTER (WHERE created_at >= now() - interval '7 days')::int  p7,
         COUNT(DISTINCT motorista_id)  FILTER (WHERE created_at >= now() - interval '15 days')::int m15,
         COUNT(DISTINCT passageiro_id) FILTER (WHERE created_at >= now() - interval '15 days')::int p15,
         COUNT(DISTINCT motorista_id)  FILTER (WHERE created_at >= now() - interval '30 days')::int m30,
         COUNT(DISTINCT passageiro_id) FILTER (WHERE created_at >= now() - interval '30 days')::int p30,
         COUNT(DISTINCT motorista_id)::int  m90,
         COUNT(DISTINCT passageiro_id)::int p90
       FROM corridas
       WHERE tenant_id = $1 AND origem_lat IS NOT NULL AND origem_lng IS NOT NULL
         AND created_at >= now() - interval '90 days'`,
      [tenantId],
    );
    const r = rows[0] ?? {};
    const linhas: [number, number, number][] = [
      [7, Number(r.m7 ?? 0), Number(r.p7 ?? 0)],
      [15, Number(r.m15 ?? 0), Number(r.p15 ?? 0)],
      [30, Number(r.m30 ?? 0), Number(r.p30 ?? 0)],
      [90, Number(r.m90 ?? 0), Number(r.p90 ?? 0)],
    ];
    for (const [j, m, p] of linhas) {
      await this.db.query(
        `INSERT INTO heatmap_window_uniques (tenant_id, janela_dias, motoristas_unicos, passageiros_unicos, computed_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (tenant_id, janela_dias) DO UPDATE SET
           motoristas_unicos = EXCLUDED.motoristas_unicos,
           passageiros_unicos = EXCLUDED.passageiros_unicos,
           computed_at = now()`,
        [tenantId, j, m, p],
      );
    }
  }

  private async tenantsRecentes(dias: number): Promise<string[]> {
    const rows: { tenant_id: string }[] = await this.db.query(
      `SELECT DISTINCT tenant_id FROM corridas
       WHERE created_at >= now() - ($1 || ' days')::interval
         AND origem_lat IS NOT NULL AND origem_lng IS NOT NULL`,
      [String(dias)],
    );
    return rows.map((r) => r.tenant_id).filter(Boolean);
  }

  /** Dia mais antigo com corrida georreferenciada (para o backfill). */
  async primeiroDia(): Promise<string | null> {
    const r = await this.db.query(
      `SELECT MIN(created_at)::date::text AS d FROM corridas WHERE origem_lat IS NOT NULL AND origem_lng IS NOT NULL`,
    );
    return r?.[0]?.d ?? null;
  }

  private static ontem(): string {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  private static addDays(iso: string, n: number): string {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  /**
   * Varre do dia mais antigo até ONTEM, dia a dia. Retomável (cada dia é
   * idempotente). Nunca processa "hoje" (parcial — lido ao vivo pelo endpoint).
   */
  async backfill(opts: { desde?: string; ate?: string } = {}): Promise<{ dias: number; primeiro: string | null; ultimo: string | null }> {
    const inicio = opts.desde ?? (await this.primeiroDia());
    if (!inicio) return { dias: 0, primeiro: null, ultimo: null };
    const fim = opts.ate ?? HeatmapSnapshotEngine.ontem();
    if (inicio > fim) return { dias: 0, primeiro: inicio, ultimo: fim };

    let dias = 0;
    for (let d = inicio; d <= fim; d = HeatmapSnapshotEngine.addDays(d, 1)) {
      await this.recomputarDia(d);
      dias++;
    }
    await this.recomputarWindowUniques();
    await this.db.query(`UPDATE heatmap_snapshot_meta SET ultimo_backfill = now() WHERE id = 1`);
    this.logger.log(`Backfill do mapa de calor: ${dias} dias (${inicio} → ${fim}) + janelas de uniques.`);
    return { dias, primeiro: inicio, ultimo: fim };
  }

  /**
   * Alvo do cron: reprocessa HOJE (parcial), D-1 e D-2 (corridas finalizam/
   * estornam com atraso) + recalcula as janelas móveis de uniques. Depois disso
   * o endpoint NUNCA roda um COUNT(DISTINCT) — tudo sai de snapshot.
   */
  async recomputarRecentes(): Promise<void> {
    const hoje = new Date().toISOString().slice(0, 10);
    await this.recomputarDia(hoje);
    await this.recomputarDia(HeatmapSnapshotEngine.addDays(HeatmapSnapshotEngine.ontem(), 0));
    await this.recomputarDia(HeatmapSnapshotEngine.addDays(HeatmapSnapshotEngine.ontem(), -1));
    await this.recomputarWindowUniques();
  }

  /** Refresh intradiário do dia corrente (job leve a cada 10 min). */
  async refreshHoje(): Promise<void> {
    const hoje = new Date().toISOString().slice(0, 10);
    await this.recomputarDia(hoje);
    await this.recomputarWindowUniques();
  }

  /**
   * Reconciliação forense de UM dia fechado: SUM(linha de total do snapshot)
   * tem de bater EXATAMENTE com a agregação ao vivo de `corridas` (mesmo
   * filtro: com coordenada). Divergência → o chamador loga ERRO + Sentry.
   */
  async reconciliar(dia: string): Promise<ReconResult> {
    const snap = await this.db.query(
      `SELECT COALESCE(SUM(corridas),0)::int c, COALESCE(SUM(corridas_finalizadas),0)::int f,
              COALESCE(SUM(corridas_canceladas),0)::int x, COALESCE(SUM(receita),0)::numeric r
       FROM heatmap_snapshots WHERE data_referencia = $1::date AND hora_referencia = -1`,
      [dia],
    );
    const live = await this.db.query(
      `SELECT COUNT(*)::int c,
              COUNT(*) FILTER (WHERE status = 'FINALIZADA')::int f,
              COUNT(*) FILTER (WHERE status = 'CANCELADA')::int x,
              COALESCE(SUM(valor_total) FILTER (WHERE status = 'FINALIZADA'),0)::numeric r
       FROM corridas c
       WHERE ${DIA} AND ${COORDS}`,
      [dia],
    );
    const s = snap[0] ?? {};
    const l = live[0] ?? {};
    const divergencias: ReconResult['divergencias'] = {};
    const cmp = (k: string, a: number, b: number) => {
      if (Math.abs(Number(a) - Number(b)) > 0.01) divergencias[k] = { snapshot: Number(a), fonte: Number(b) };
    };
    cmp('corridas', s.c, l.c);
    cmp('finalizadas', s.f, l.f);
    cmp('canceladas', s.x, l.x);
    cmp('receita', s.r, l.r);
    const ok = Object.keys(divergencias).length === 0;
    await this.db.query(`UPDATE heatmap_snapshot_meta SET ultima_reconciliacao_ok = $1 WHERE id = 1`, [ok]);
    return { ok, dia, divergencias };
  }

  async status(): Promise<{
    linhas: number; totais: number; celulas: number;
    dailyUniques: number; windowUniques: number;
    redeLinhas: number; redeCelulas: number;
    ultimoDia: string | null; ultimoBackfill: string | null; ultimaReconciliacaoOk: boolean | null;
  }> {
    const [c, du, wu, r, m] = await Promise.all([
      this.db.query(
        `SELECT COUNT(*)::int total,
                COUNT(*) FILTER (WHERE hora_referencia = -1)::int totais,
                COUNT(*) FILTER (WHERE hora_referencia <> -1)::int celulas
         FROM heatmap_snapshots`,
      ),
      this.db.query(`SELECT COUNT(*)::int n FROM heatmap_daily_uniques`),
      this.db.query(`SELECT COUNT(*)::int n FROM heatmap_window_uniques`),
      this.db.query(
        `SELECT COUNT(*)::int total,
                COUNT(*) FILTER (WHERE tenant_id IS NULL AND cell_lat IS NOT NULL)::int celulas
         FROM heatmap_network_snapshots`,
      ),
      this.db.query(`SELECT ultimo_dia::text d, ultimo_backfill::text b, ultima_reconciliacao_ok ok FROM heatmap_snapshot_meta WHERE id = 1`),
    ]);
    return {
      linhas: c[0]?.total ?? 0,
      totais: c[0]?.totais ?? 0,
      celulas: c[0]?.celulas ?? 0,
      dailyUniques: du[0]?.n ?? 0,
      windowUniques: wu[0]?.n ?? 0,
      redeLinhas: r[0]?.total ?? 0,
      redeCelulas: r[0]?.celulas ?? 0,
      ultimoDia: m[0]?.d ?? null,
      ultimoBackfill: m[0]?.b ?? null,
      ultimaReconciliacaoOk: m[0]?.ok ?? null,
    };
  }

  /** Atividade do dia corrente para as gauges de observabilidade. */
  async atividadeHoje(): Promise<{ tenants: number; drivers: number; passengers: number }> {
    const hoje = new Date().toISOString().slice(0, 10);
    const r = await this.db.query(
      `SELECT COUNT(*)::int tenants,
              COALESCE(SUM(motoristas_unicos),0)::int drivers,
              COALESCE(SUM(passageiros_unicos),0)::int passengers
       FROM heatmap_daily_uniques WHERE dia = $1::date`,
      [hoje],
    );
    return { tenants: r[0]?.tenants ?? 0, drivers: r[0]?.drivers ?? 0, passengers: r[0]?.passengers ?? 0 };
  }

  /** Reconciliação forense dos uniques diários de um dia fechado. */
  async reconciliarUniques(dia: string): Promise<ReconResult> {
    const snap = await this.db.query(
      `SELECT COALESCE(SUM(motoristas_unicos),0)::int m, COALESCE(SUM(passageiros_unicos),0)::int p
       FROM heatmap_daily_uniques WHERE dia = $1::date`,
      [dia],
    );
    // "uniques do dia" somados por tenant == uniques ao vivo por tenant somados
    const live = await this.db.query(
      `SELECT COALESCE(SUM(m),0)::int m, COALESCE(SUM(p),0)::int p FROM (
         SELECT tenant_id, COUNT(DISTINCT motorista_id)::int m, COUNT(DISTINCT passageiro_id)::int p
         FROM corridas c WHERE ${DIA} AND ${COORDS} GROUP BY tenant_id
       ) x`,
      [dia],
    );
    const divergencias: ReconResult['divergencias'] = {};
    if (Number(snap[0]?.m ?? 0) !== Number(live[0]?.m ?? 0)) divergencias['motoristas_unicos'] = { snapshot: Number(snap[0].m), fonte: Number(live[0].m) };
    if (Number(snap[0]?.p ?? 0) !== Number(live[0]?.p ?? 0)) divergencias['passageiros_unicos'] = { snapshot: Number(snap[0].p), fonte: Number(live[0].p) };
    return { ok: Object.keys(divergencias).length === 0, dia, divergencias };
  }
}
