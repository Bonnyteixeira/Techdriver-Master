import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AnalyticsRollupDiario } from './entities/analytics-rollup-diario.entity';
import { ReadReplicaService } from '../common/database/read-replica.service';

// Gate 11 — Analytics Rollup Engine.
//
// recomputarDia  : recomputa 1 dia (tenant ou rede) — DELETE + INSERT dentro de
//                  uma txn com advisory lock por dia. Idempotente e seguro sob
//                  concorrência (cron × novas corridas × cancelamentos).
// backfill       : varre do dia mais antigo até ANTEONTEM, dia a dia. Retomável
//                  (cada dia é idempotente). Nunca processa "hoje" nem "ontem"
//                  parcial — o cron cuida de D-1/D-2 quando fecham.
// recomputarRecentes: alvo do cron — reprocessa D-1 e D-2 (corridas finalizam /
//                  estornam com atraso).
// reconciliar    : SUM(rollup) vs SUM(corridas/payments) para dia < hoje. Exato.
// somaHistorico  : lê o rollup e devolve os agregados prontos p/ os endpoints.
//
// O DIA CORRENTE nunca sai do rollup — é sempre lido ao vivo pelos endpoints e
// somado por cima (poucos milhares de linhas).

export interface HistoricoAgg {
  total: number; finalizadas: number; canceladas: number; aceitas: number; comMotorista: number;
  receitaBruta: number; receitaLiquida: number;
  esperaSoma: number; esperaCount: number;
  embarqueSoma: number; embarqueCount: number;
  viagemSoma: number; viagemCount: number;
  porStatus: Record<string, number>;
  porHora: Record<string, { total: number; aceitas: number }>;
  porFormaPagamento: Record<string, number>;
  porMetodoCorrida: Record<string, number>;
  cancelamentoMotivos: Record<string, number>;
  receitaPorDia: { dia: string; valor: number }[];
  corridasPorDia: { dia: string; total: number }[];
  receitaPorMes: { mes: string; valor: number }[];
  // Gate 12.1 — mês corrente (dias fechados) e por-dia-da-semana já vêm na
  // mesma linha do consolidado; getExecutivo/getCorridasReal não fazem mais
  // uma 2ª/3ª leitura só pra isso.
  mesTotal: number; mesFinalizadas: number; mesCanceladas: number;
  porDiaSemana: Record<number, number>;
}

const CORRIDA_DIA_FILTRO = `created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')`;

@Injectable()
export class AnalyticsRollupService {
  private readonly logger = new Logger('AnalyticsRollup');

  constructor(
    @InjectRepository(AnalyticsRollupDiario)
    private readonly repo: Repository<AnalyticsRollupDiario>,
    private readonly replica: ReadReplicaService,
  ) {}

  private get db() {
    return this.repo.manager;
  }

  // Gate 12.1 (FASE 6) — o caminho de LEITURA dos dashboards (somaHistorico,
  // porFranquia, porDiaSemana, contarMesAteOntem) roteia para a réplica de
  // Analytics quando DB_REPLICA_HOST está setado; sem réplica, cai no master.
  // reconciliar()/primeiroDia()/status() continuam no MASTER (consistência —
  // rodam logo após uma escrita do cron).
  private get read() {
    return this.replica;
  }

  /** Recomputa o rollup de UM dia. `tenantId` omitido = todos os tenants com movimento no dia. */
  async recomputarDia(dia: string, tenantId?: string): Promise<number> {
    return this.db.transaction(async (m) => {
      // serializa com outros recomputes do MESMO dia (cron × trigger × backfill)
      await m.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`ard-${dia}-${tenantId ?? 'all'}`]);
      await m.query(
        `DELETE FROM analytics_rollup_diario WHERE dia = $1::date AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [dia, tenantId ?? null],
      );
      const res = await m.query(
        `INSERT INTO analytics_rollup_diario (
           tenant_id, dia, corridas_total, corridas_finalizadas, corridas_canceladas, corridas_aceitas,
           corridas_com_motorista, por_status, receita_bruta, receita_liquida,
           espera_soma_min, espera_count, embarque_soma_min, embarque_count, viagem_soma_min, viagem_count,
           por_hora, por_forma_pagamento, por_metodo_corrida, cancelamento_motivos, updated_at)
         SELECT
           tt.tenant_id, $1::date,
           COALESCE(cor.total,0), COALESCE(cor.fin,0), COALESCE(cor.can,0), COALESCE(cor.aceitas,0),
           COALESCE(cor.com_mot,0), COALESCE(ps.j,'{}'::jsonb),
           COALESCE(pay.bruta,0), COALESCE(pay.liquida,0),
           COALESCE(cor.espera_soma,0), COALESCE(cor.espera_cnt,0),
           COALESCE(cor.embarque_soma,0), COALESCE(cor.embarque_cnt,0),
           COALESCE(cor.viagem_soma,0), COALESCE(cor.viagem_cnt,0),
           COALESCE(ph.j,'{}'::jsonb), COALESCE(pf.j,'{}'::jsonb),
           COALESCE(pm.j,'{}'::jsonb), COALESCE(cm.j,'{}'::jsonb), now()
         FROM (
           SELECT tenant_id FROM corridas WHERE ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2)
           UNION
           SELECT tenant_id FROM payments WHERE ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2)
         ) tt
         LEFT JOIN (
           SELECT tenant_id,
             COUNT(*)::int total,
             COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin,
             COUNT(*) FILTER (WHERE status='CANCELADA')::int can,
             COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','AGUARDANDO_PAGAMENTO','BUSCANDO_MOTORISTA'))::int aceitas,
             COUNT(*) FILTER (WHERE motorista_id IS NOT NULL)::int com_mot,
             COALESCE(SUM(EXTRACT(EPOCH FROM (aceito_at - created_at))/60)
               FILTER (WHERE aceito_at IS NOT NULL AND EXTRACT(EPOCH FROM (aceito_at - created_at))/60 BETWEEN 0 AND 60),0) espera_soma,
             COUNT(*) FILTER (WHERE aceito_at IS NOT NULL AND EXTRACT(EPOCH FROM (aceito_at - created_at))/60 BETWEEN 0 AND 60)::int espera_cnt,
             COALESCE(SUM(EXTRACT(EPOCH FROM (iniciado_at - aceito_at))/60)
               FILTER (WHERE aceito_at IS NOT NULL AND iniciado_at IS NOT NULL AND EXTRACT(EPOCH FROM (iniciado_at - aceito_at))/60 BETWEEN 0 AND 60),0) embarque_soma,
             COUNT(*) FILTER (WHERE aceito_at IS NOT NULL AND iniciado_at IS NOT NULL AND EXTRACT(EPOCH FROM (iniciado_at - aceito_at))/60 BETWEEN 0 AND 60)::int embarque_cnt,
             COALESCE(SUM(duracao_minutos) FILTER (WHERE status='FINALIZADA' AND duracao_minutos > 0),0) viagem_soma,
             COUNT(*) FILTER (WHERE status='FINALIZADA' AND duracao_minutos > 0)::int viagem_cnt
           FROM corridas WHERE ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2)
           GROUP BY tenant_id
         ) cor ON cor.tenant_id = tt.tenant_id
         LEFT JOIN (
           SELECT tenant_id, jsonb_object_agg(status, n) j FROM (
             SELECT tenant_id, status::text status, COUNT(*)::int n FROM corridas
             WHERE ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY tenant_id, status
           ) x GROUP BY tenant_id
         ) ps ON ps.tenant_id = tt.tenant_id
         LEFT JOIN (
           SELECT tenant_id, jsonb_object_agg(h::text, jsonb_build_object('total', total, 'aceitas', aceitas)) j FROM (
             SELECT tenant_id, EXTRACT(HOUR FROM created_at)::int h,
               COUNT(*)::int total, COUNT(*) FILTER (WHERE aceito_at IS NOT NULL)::int aceitas
             FROM corridas WHERE ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY tenant_id, h
           ) x GROUP BY tenant_id
         ) ph ON ph.tenant_id = tt.tenant_id
         LEFT JOIN (
           SELECT tenant_id, jsonb_object_agg(motivo, n) j FROM (
             SELECT tenant_id, cancelamento_motivo::text motivo, COUNT(*)::int n FROM corridas
             WHERE status='CANCELADA' AND cancelamento_motivo IS NOT NULL
               AND ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY tenant_id, cancelamento_motivo
           ) x GROUP BY tenant_id
         ) cm ON cm.tenant_id = tt.tenant_id
         LEFT JOIN (
           SELECT tenant_id, jsonb_object_agg(m, n) j FROM (
             SELECT tenant_id, pagamento_metodo::text m, COUNT(*)::int n FROM corridas
             WHERE pagamento_metodo IS NOT NULL
               AND ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY tenant_id, pagamento_metodo
           ) x GROUP BY tenant_id
         ) pm ON pm.tenant_id = tt.tenant_id
         LEFT JOIN (
           SELECT tenant_id, COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liquida FROM payments
           WHERE status='APROVADO' AND ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY tenant_id
         ) pay ON pay.tenant_id = tt.tenant_id
         LEFT JOIN (
           SELECT tenant_id, jsonb_object_agg(method, n) j FROM (
             SELECT tenant_id, method::text method, COUNT(*)::int n FROM payments
             WHERE ${CORRIDA_DIA_FILTRO} AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY tenant_id, method
           ) x GROUP BY tenant_id
         ) pf ON pf.tenant_id = tt.tenant_id
         RETURNING tenant_id`,
        [dia, tenantId ?? null],
      );
      // pg devolve as linhas do RETURNING; sem ele o count vinha sempre 0 e o
      // log do cron / onProgress do backfill mentiam "0 tenants".
      return Array.isArray(res) ? res.length : (Array.isArray(res?.[0]) ? res[0].length : (res?.[1] ?? 0));
    });
  }

  /**
   * Data (AAAA-MM-DD) de N dias atrás, no fuso LOCAL do processo (= fuso do
   * container/servidor = sessão do banco). NÃO usa toISOString() (UTC), que
   * causava off-by-one entre ~21h e meia-noite no horário de Brasília — o dia
   * "hoje" do rollup passava a ser "amanhã" do banco.
   */
  private diaOffset(n: number): string {
    const d = new Date(Date.now() - n * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Menor dia com movimento (corrida ou pagamento). AAAA-MM-DD ou null. */
  async primeiroDia(): Promise<string | null> {
    // ::text força AAAA-MM-DD. Sem isso, o driver pg devolve `date` como objeto
    // Date de JS e `String(date).slice(0,10)` virava "Sat Aug 22" — a comparação
    // lexicográfica em backfill() (`d <= ate`) falhava e o backfill não
    // materializava NADA (dias:0) silenciosamente.
    const [r] = await this.db.query(
      `SELECT LEAST(
         (SELECT MIN(created_at) FROM corridas),
         (SELECT MIN(created_at) FROM payments)
       )::date::text as d`,
    );
    return r?.d ? String(r.d).slice(0, 10) : null;
  }

  /**
   * Backfill: recomputa todos os dias FECHADOS — do dia mais antigo até ONTEM
   * (D-1) inclusive. "Hoje" é o único dia parcial e nunca entra no rollup (os
   * endpoints somam `hojeAoVivo()` por cima). Se o backfill parasse em D-2, as
   * corridas de ONTEM ficariam num limbo — fora do rollup E fora de hojeAoVivo
   * — até o primeiro cron das 00:30, sumindo dos totais de Analytics.
   * O cron (recomputarRecentes: D-1 e D-2) só REFINA esses dois dias conforme
   * corridas fecham/estornam com atraso — a linha já existe.
   * Retomável: cada dia é idempotente; `desde` permite continuar de onde parou.
   */
  async backfill(opts: { desde?: string; ate?: string; onProgress?: (dia: string, tenants: number) => void } = {}): Promise<{ dias: number; primeiro: string; ultimo: string }> {
    const primeiro = opts.desde ?? (await this.primeiroDia());
    if (!primeiro) return { dias: 0, primeiro: '', ultimo: '' };
    const ate = opts.ate ?? this.diaOffset(1); // até ONTEM (D-1) inclusive
    let d = primeiro;
    let n = 0;
    while (d <= ate) {
      const tenants = await this.recomputarDia(d);
      opts.onProgress?.(d, tenants);
      n++;
      d = new Date(new Date(d).getTime() + 86400000).toISOString().slice(0, 10);
    }
    return { dias: n, primeiro, ultimo: ate };
  }

  /** Alvo do cron: D-1 e D-2 (rede inteira). */
  async recomputarRecentes(): Promise<void> {
    for (const n of [2, 1]) {
      const dia = this.diaOffset(n);
      const t = await this.recomputarDia(dia);
      this.logger.log(`cron rollup: dia ${dia} recomputado (${t} tenants)`);
    }
  }

  /**
   * Reconciliação forense: SUM(rollup) vs SUM(corridas/payments) para dia < hoje.
   * Diferença permitida: 0. Retorna as divergências (vazio = OK).
   */
  async reconciliar(tenantId?: string): Promise<{ ok: boolean; divergencias: { campo: string; rollup: number; origem: number; delta: number; tenantId?: string }[] }> {
    const hoje = this.diaOffset(0);
    const p = [tenantId ?? null, hoje];

    const [roll] = await this.db.query(
      `SELECT COALESCE(SUM(corridas_total),0) total, COALESCE(SUM(corridas_finalizadas),0) fin,
              COALESCE(SUM(corridas_canceladas),0) can, COALESCE(SUM(receita_bruta),0) bruta,
              COALESCE(SUM(receita_liquida),0) liquida
       FROM analytics_rollup_diario WHERE dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)`, p);
    const [cor] = await this.db.query(
      `SELECT COUNT(*)::bigint total,
              COUNT(*) FILTER (WHERE status='FINALIZADA')::bigint fin,
              COUNT(*) FILTER (WHERE status='CANCELADA')::bigint can
       FROM corridas WHERE created_at < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)`, p);
    const [pay] = await this.db.query(
      `SELECT COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liquida
       FROM payments WHERE status='APROVADO' AND created_at < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)`, p);

    // Gate Final — o consolidado (analytics_hist_consolidado) é o que os
    // endpoints SERVEM. Se ele driftar do rollup (bug no consolidar(), escrita
    // indevida) a reconciliação tem que acusar, não só validar rollup↔fonte.
    const consTid = tenantId ?? '00000000-0000-0000-0000-000000000000';
    const [cons] = await this.db.query(
      `SELECT COALESCE(total,0) total, COALESCE(finalizadas,0) fin, COALESCE(canceladas,0) can,
              COALESCE(receita_bruta,0) bruta, COALESCE(receita_liquida,0) liquida
       FROM analytics_hist_consolidado WHERE tenant_id = $1`, [consTid]);

    const cmp: [string, number, number][] = [
      ['corridas_total', Number(roll.total), Number(cor.total)],
      ['corridas_finalizadas', Number(roll.fin), Number(cor.fin)],
      ['corridas_canceladas', Number(roll.can), Number(cor.can)],
      ['receita_bruta', Number(roll.bruta), Number(pay.bruta)],
      ['receita_liquida', Number(roll.liquida), Number(pay.liquida)],
    ];
    if (cons) {
      cmp.push(
        ['consolidado_total', Number(cons.total), Number(roll.total)],
        ['consolidado_finalizadas', Number(cons.fin), Number(roll.fin)],
        ['consolidado_canceladas', Number(cons.can), Number(roll.can)],
        ['consolidado_receita_bruta', Number(cons.bruta), Number(roll.bruta)],
        ['consolidado_receita_liquida', Number(cons.liquida), Number(roll.liquida)],
      );
    }
    const divergencias = cmp
      .filter(([, r, o]) => Math.abs(r - o) > 0.005)
      .map(([campo, r, o]) => ({ campo, rollup: r, origem: o, delta: +(r - o).toFixed(2), tenantId }));
    return { ok: divergencias.length === 0, divergencias };
  }

  private histZero(): HistoricoAgg {
    return {
      total: 0, finalizadas: 0, canceladas: 0, aceitas: 0, comMotorista: 0,
      receitaBruta: 0, receitaLiquida: 0, esperaSoma: 0, esperaCount: 0,
      embarqueSoma: 0, embarqueCount: 0, viagemSoma: 0, viagemCount: 0,
      porStatus: {}, porHora: {}, porFormaPagamento: {}, porMetodoCorrida: {},
      cancelamentoMotivos: {}, receitaPorDia: [], corridasPorDia: [], receitaPorMes: [],
      mesTotal: 0, mesFinalizadas: 0, mesCanceladas: 0, porDiaSemana: {},
    };
  }

  /**
   * Gate 12.1 (FASE 2) — 1 leitura: a linha consolidada do tenant (ou a de
   * REDE, sentinela UUID-zero). Sem `desde` → cai no cálculo direto (uso raro,
   * fora do hot path). O consolidado é recomputado pelo job de snapshot.
   */
  async somaHistorico(tenantId: string | undefined, desde?: string): Promise<HistoricoAgg> {
    if (desde) return this.somaHistoricoDireto(tenantId, desde);
    const tid = tenantId ?? '00000000-0000-0000-0000-000000000000';
    const [row] = await this.read.query(
      `SELECT * FROM analytics_hist_consolidado WHERE tenant_id = $1`, [tid]);
    if (!row) return this.histZero();
    return {
      total: Number(row.total), finalizadas: Number(row.finalizadas), canceladas: Number(row.canceladas),
      aceitas: Number(row.aceitas), comMotorista: Number(row.com_motorista),
      receitaBruta: Number(row.receita_bruta), receitaLiquida: Number(row.receita_liquida),
      esperaSoma: Number(row.espera_soma_min), esperaCount: Number(row.espera_count),
      embarqueSoma: Number(row.embarque_soma_min), embarqueCount: Number(row.embarque_count),
      viagemSoma: Number(row.viagem_soma_min), viagemCount: Number(row.viagem_count),
      porStatus: row.por_status ?? {}, porHora: row.por_hora ?? {},
      porFormaPagamento: row.por_forma_pagamento ?? {}, porMetodoCorrida: row.por_metodo_corrida ?? {},
      cancelamentoMotivos: row.cancelamento_motivos ?? {},
      receitaPorDia: row.receita_por_dia ?? [], corridasPorDia: row.corridas_por_dia ?? [],
      receitaPorMes: row.receita_por_mes ?? [],
      mesTotal: Number(row.mes_total ?? 0), mesFinalizadas: Number(row.mes_finalizadas ?? 0), mesCanceladas: Number(row.mes_canceladas ?? 0),
      porDiaSemana: Object.fromEntries(Object.entries(row.por_dia_semana ?? {}).map(([k, v]) => [Number(k), Number(v)])),
    };
  }

  /** Cálculo direto do rollup (referência de reconciliação + caso `desde`). */
  async somaHistoricoDireto(tenantId: string | undefined, desde?: string): Promise<HistoricoAgg> {
    const hoje = this.diaOffset(0);
    const cond = `dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)` + (desde ? ` AND dia >= $3::date` : '');
    const params: unknown[] = desde ? [tenantId ?? null, hoje, desde] : [tenantId ?? null, hoje];

    const q = this.read; // FASE 6 — leitura de dashboard vai para a réplica
    const [esc] = await q.query(
      `SELECT
         COALESCE(SUM(corridas_total),0)::bigint total, COALESCE(SUM(corridas_finalizadas),0)::bigint fin,
         COALESCE(SUM(corridas_canceladas),0)::bigint can, COALESCE(SUM(corridas_aceitas),0)::bigint aceitas,
         COALESCE(SUM(corridas_com_motorista),0)::bigint com_mot,
         COALESCE(SUM(receita_bruta),0) bruta, COALESCE(SUM(receita_liquida),0) liquida,
         COALESCE(SUM(espera_soma_min),0) espera_soma, COALESCE(SUM(espera_count),0)::bigint espera_cnt,
         COALESCE(SUM(embarque_soma_min),0) embarque_soma, COALESCE(SUM(embarque_count),0)::bigint embarque_cnt,
         COALESCE(SUM(viagem_soma_min),0) viagem_soma, COALESCE(SUM(viagem_count),0)::bigint viagem_cnt
       FROM analytics_rollup_diario WHERE ${cond}`, params);

    const somaJson = async (col: string) => {
      const rows = await q.query(
        `SELECT key k, SUM((value)::numeric) v
         FROM analytics_rollup_diario r, jsonb_each_text(r.${col})
         WHERE ${cond} GROUP BY key`, params);
      return Object.fromEntries(rows.map((x: any) => [x.k, Number(x.v)])) as Record<string, number>;
    };
    const porHoraRows = await q.query(
      `SELECT key h, SUM((value->>'total')::int) t, SUM((value->>'aceitas')::int) a
       FROM analytics_rollup_diario r, jsonb_each(r.por_hora)
       WHERE ${cond} GROUP BY key`, params);
    const porHora: Record<string, { total: number; aceitas: number }> = {};
    for (const x of porHoraRows) porHora[x.h] = { total: Number(x.t), aceitas: Number(x.a) };

    // séries por dia (últimos 14) e por mês (últimos 7) — direto do rollup
    const receitaPorDia = await q.query(
      `SELECT to_char(dia,'DD/MM') d, SUM(receita_bruta) v FROM analytics_rollup_diario
       WHERE dia < $2::date AND dia >= $2::date - 14 AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY dia ORDER BY dia`,
      [tenantId ?? null, hoje]);
    const corridasPorDia = await q.query(
      `SELECT to_char(dia,'DD/MM') d, SUM(corridas_total) v FROM analytics_rollup_diario
       WHERE dia < $2::date AND dia >= $2::date - 14 AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY dia ORDER BY dia`,
      [tenantId ?? null, hoje]);
    const receitaPorMes = await q.query(
      `SELECT to_char(date_trunc('month', dia),'Mon/YY') m, SUM(receita_bruta) v FROM analytics_rollup_diario
       WHERE dia < $2::date AND dia >= $2::date - INTERVAL '7 months' AND ($1::uuid IS NULL OR tenant_id = $1)
       GROUP BY date_trunc('month', dia) ORDER BY date_trunc('month', dia) DESC LIMIT 6`,
      [tenantId ?? null, hoje]);
    const [mes] = await q.query(
      `SELECT COALESCE(SUM(corridas_total),0)::bigint t, COALESCE(SUM(corridas_finalizadas),0)::bigint f, COALESCE(SUM(corridas_canceladas),0)::bigint c
       FROM analytics_rollup_diario WHERE dia >= date_trunc('month',$2::date)::date AND dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null, hoje]);
    const dowRows = await q.query(
      `SELECT EXTRACT(DOW FROM dia)::int dow, COALESCE(SUM(corridas_total),0)::bigint n FROM analytics_rollup_diario
       WHERE dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`, [tenantId ?? null, hoje]);

    return {
      total: Number(esc.total), finalizadas: Number(esc.fin), canceladas: Number(esc.can),
      aceitas: Number(esc.aceitas), comMotorista: Number(esc.com_mot),
      receitaBruta: Number(esc.bruta), receitaLiquida: Number(esc.liquida),
      esperaSoma: Number(esc.espera_soma), esperaCount: Number(esc.espera_cnt),
      embarqueSoma: Number(esc.embarque_soma), embarqueCount: Number(esc.embarque_cnt),
      viagemSoma: Number(esc.viagem_soma), viagemCount: Number(esc.viagem_cnt),
      porStatus: await somaJson('por_status'),
      porHora,
      porFormaPagamento: await somaJson('por_forma_pagamento'),
      porMetodoCorrida: await somaJson('por_metodo_corrida'),
      cancelamentoMotivos: await somaJson('cancelamento_motivos'),
      receitaPorDia: receitaPorDia.map((x: any) => ({ dia: x.d, valor: Number(x.v) })),
      corridasPorDia: corridasPorDia.map((x: any) => ({ dia: x.d, total: Number(x.v) })),
      receitaPorMes: receitaPorMes.map((x: any) => ({ mes: x.m, valor: Number(x.v) })),
      mesTotal: Number(mes?.t ?? 0), mesFinalizadas: Number(mes?.f ?? 0), mesCanceladas: Number(mes?.c ?? 0),
      porDiaSemana: Object.fromEntries(dowRows.map((r: any) => [Number(r.dow), Number(r.n)])),
    };
  }

  /** Gate 12.1 — do consolidado (colunas mes_*). "Hoje" o endpoint soma por cima. */
  async contarMesAteOntem(tenantId?: string): Promise<{ total: number; finalizadas: number; canceladas: number }> {
    const tid = tenantId ?? '00000000-0000-0000-0000-000000000000';
    const [r] = await this.read.query(
      `SELECT mes_total, mes_finalizadas, mes_canceladas FROM analytics_hist_consolidado WHERE tenant_id = $1`, [tid]);
    return { total: Number(r?.mes_total ?? 0), finalizadas: Number(r?.mes_finalizadas ?? 0), canceladas: Number(r?.mes_canceladas ?? 0) };
  }

  /** Gate 12.1 — do consolidado (jsonb por_dia_semana). */
  async porDiaSemana(tenantId?: string): Promise<Record<number, number>> {
    const tid = tenantId ?? '00000000-0000-0000-0000-000000000000';
    const [r] = await this.read.query(
      `SELECT por_dia_semana FROM analytics_hist_consolidado WHERE tenant_id = $1`, [tid]);
    const j = r?.por_dia_semana ?? {};
    return Object.fromEntries(Object.entries(j).map(([k, v]) => [Number(k), Number(v)]));
  }

  /**
   * Gate 12.1 — recomputa analytics_hist_consolidado (1 linha/tenant + REDE).
   * GROUP BY sobre o rollup, uma passada. Alvo do job de snapshot.
   */
  async consolidar(): Promise<{ linhas: number; ms: number }> {
    const t0 = Date.now();
    const hoje = this.diaOffset(0);
    // por tenant + linha de REDE (GROUPING SETS) — escalares, jsonb, séries, mês, DOW
    await this.db.query(
      `INSERT INTO analytics_hist_consolidado (
         tenant_id, total, finalizadas, canceladas, aceitas, com_motorista,
         receita_bruta, receita_liquida, espera_soma_min, espera_count,
         embarque_soma_min, embarque_count, viagem_soma_min, viagem_count,
         por_status, por_hora, por_forma_pagamento, por_metodo_corrida, cancelamento_motivos,
         por_dia_semana, receita_por_dia, corridas_por_dia, receita_por_mes,
         mes_total, mes_finalizadas, mes_canceladas, updated_at)
       WITH base AS (
         SELECT * FROM analytics_rollup_diario WHERE dia < $1::date
       ),
       esc AS (
         SELECT COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid) tid,
           SUM(corridas_total)::bigint total, SUM(corridas_finalizadas)::bigint fin,
           SUM(corridas_canceladas)::bigint can, SUM(corridas_aceitas)::bigint aceitas,
           SUM(corridas_com_motorista)::bigint com_mot,
           SUM(receita_bruta) rb, SUM(receita_liquida) rl,
           SUM(espera_soma_min) es, SUM(espera_count)::bigint ec,
           SUM(embarque_soma_min) ems, SUM(embarque_count)::bigint emc,
           SUM(viagem_soma_min) vs, SUM(viagem_count)::bigint vc,
           SUM(corridas_total) FILTER (WHERE dia >= date_trunc('month',$1::date)::date)::bigint mt,
           SUM(corridas_finalizadas) FILTER (WHERE dia >= date_trunc('month',$1::date)::date)::bigint mf,
           SUM(corridas_canceladas) FILTER (WHERE dia >= date_trunc('month',$1::date)::date)::bigint mc
         FROM base GROUP BY GROUPING SETS ((tenant_id), ())
       ),
       js AS (
         SELECT tid, jsonb_object_agg(k, v) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid, key k, SUM(value::numeric) v
           FROM base r, jsonb_each_text(r.por_status) GROUP BY GROUPING SETS ((tenant_id, key),(key))
         ) x GROUP BY tid
       ),
       jfp AS (
         SELECT tid, jsonb_object_agg(k, v) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid, key k, SUM(value::numeric) v
           FROM base r, jsonb_each_text(r.por_forma_pagamento) GROUP BY GROUPING SETS ((tenant_id, key),(key))
         ) x GROUP BY tid
       ),
       jmc AS (
         SELECT tid, jsonb_object_agg(k, v) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid, key k, SUM(value::numeric) v
           FROM base r, jsonb_each_text(r.por_metodo_corrida) GROUP BY GROUPING SETS ((tenant_id, key),(key))
         ) x GROUP BY tid
       ),
       jcm AS (
         SELECT tid, jsonb_object_agg(k, v) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid, key k, SUM(value::numeric) v
           FROM base r, jsonb_each_text(r.cancelamento_motivos) GROUP BY GROUPING SETS ((tenant_id, key),(key))
         ) x GROUP BY tid
       ),
       jph AS (
         SELECT tid, jsonb_object_agg(h, jsonb_build_object('total', t, 'aceitas', a)) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid, key h,
             SUM((value->>'total')::int) t, SUM((value->>'aceitas')::int) a
           FROM base r, jsonb_each(r.por_hora) GROUP BY GROUPING SETS ((tenant_id, key),(key))
         ) x GROUP BY tid
       ),
       jdow AS (
         SELECT tid, jsonb_object_agg(dow::text, n) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid,
             EXTRACT(DOW FROM dia)::int dow, SUM(corridas_total)::bigint n
           FROM base GROUP BY GROUPING SETS ((tenant_id, EXTRACT(DOW FROM dia)),(EXTRACT(DOW FROM dia)))
         ) x GROUP BY tid
       ),
       srd AS (
         SELECT tid, jsonb_agg(jsonb_build_object('dia', d, 'valor', v) ORDER BY ord) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid,
             to_char(dia,'DD/MM') d, dia ord, SUM(receita_bruta) v
           FROM base WHERE dia >= $1::date - 14
           GROUP BY GROUPING SETS ((tenant_id, dia),(dia))
         ) x GROUP BY tid
       ),
       scd AS (
         SELECT tid, jsonb_agg(jsonb_build_object('dia', d, 'total', v) ORDER BY ord) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid,
             to_char(dia,'DD/MM') d, dia ord, SUM(corridas_total) v
           FROM base WHERE dia >= $1::date - 14
           GROUP BY GROUPING SETS ((tenant_id, dia),(dia))
         ) x GROUP BY tid
       ),
       srm AS (
         SELECT tid, jsonb_agg(jsonb_build_object('mes', m, 'valor', v) ORDER BY ord DESC) j FROM (
           SELECT COALESCE(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) tid,
             to_char(date_trunc('month', dia),'Mon/YY') m, date_trunc('month', dia) ord, SUM(receita_bruta) v
           FROM base WHERE dia >= $1::date - INTERVAL '7 months'
           GROUP BY GROUPING SETS ((tenant_id, date_trunc('month', dia)),(date_trunc('month', dia)))
         ) x GROUP BY tid
       )
       SELECT esc.tid,
         COALESCE(esc.total,0), COALESCE(esc.fin,0), COALESCE(esc.can,0), COALESCE(esc.aceitas,0), COALESCE(esc.com_mot,0),
         COALESCE(esc.rb,0), COALESCE(esc.rl,0), COALESCE(esc.es,0), COALESCE(esc.ec,0),
         COALESCE(esc.ems,0), COALESCE(esc.emc,0), COALESCE(esc.vs,0), COALESCE(esc.vc,0),
         COALESCE(js.j,'{}'::jsonb), COALESCE(jph.j,'{}'::jsonb), COALESCE(jfp.j,'{}'::jsonb),
         COALESCE(jmc.j,'{}'::jsonb), COALESCE(jcm.j,'{}'::jsonb), COALESCE(jdow.j,'{}'::jsonb),
         COALESCE(srd.j,'[]'::jsonb), COALESCE(scd.j,'[]'::jsonb), COALESCE(srm.j,'[]'::jsonb),
         COALESCE(esc.mt,0), COALESCE(esc.mf,0), COALESCE(esc.mc,0), now()
       FROM esc
       LEFT JOIN js ON js.tid = esc.tid LEFT JOIN jfp ON jfp.tid = esc.tid
       LEFT JOIN jmc ON jmc.tid = esc.tid LEFT JOIN jcm ON jcm.tid = esc.tid
       LEFT JOIN jph ON jph.tid = esc.tid LEFT JOIN jdow ON jdow.tid = esc.tid
       LEFT JOIN srd ON srd.tid = esc.tid LEFT JOIN scd ON scd.tid = esc.tid LEFT JOIN srm ON srm.tid = esc.tid
       ON CONFLICT (tenant_id) DO UPDATE SET
         total=EXCLUDED.total, finalizadas=EXCLUDED.finalizadas, canceladas=EXCLUDED.canceladas,
         aceitas=EXCLUDED.aceitas, com_motorista=EXCLUDED.com_motorista,
         receita_bruta=EXCLUDED.receita_bruta, receita_liquida=EXCLUDED.receita_liquida,
         espera_soma_min=EXCLUDED.espera_soma_min, espera_count=EXCLUDED.espera_count,
         embarque_soma_min=EXCLUDED.embarque_soma_min, embarque_count=EXCLUDED.embarque_count,
         viagem_soma_min=EXCLUDED.viagem_soma_min, viagem_count=EXCLUDED.viagem_count,
         por_status=EXCLUDED.por_status, por_hora=EXCLUDED.por_hora,
         por_forma_pagamento=EXCLUDED.por_forma_pagamento, por_metodo_corrida=EXCLUDED.por_metodo_corrida,
         cancelamento_motivos=EXCLUDED.cancelamento_motivos, por_dia_semana=EXCLUDED.por_dia_semana,
         receita_por_dia=EXCLUDED.receita_por_dia, corridas_por_dia=EXCLUDED.corridas_por_dia,
         receita_por_mes=EXCLUDED.receita_por_mes,
         mes_total=EXCLUDED.mes_total, mes_finalizadas=EXCLUDED.mes_finalizadas, mes_canceladas=EXCLUDED.mes_canceladas,
         updated_at=now()`,
      [hoje],
    );
    // limpa consolidados de tenants que sumiram (mantém a linha de REDE)
    await this.db.query(
      `DELETE FROM analytics_hist_consolidado
       WHERE tenant_id <> '00000000-0000-0000-0000-000000000000'
         AND tenant_id NOT IN (SELECT id FROM tenants)`);
    const [{ n }] = await this.db.query(`SELECT COUNT(*)::int n FROM analytics_hist_consolidado`);
    return { linhas: Number(n), ms: Date.now() - t0 };
  }

  /**
   * Quebra por franquia (rede) — para getFranquias / getComparativos / receitaPorFranquia.
   * Do rollup (dias fechados); o endpoint soma "hoje" por cima só se precisar.
   */
  async porFranquia(desde?: string): Promise<{ tenantId: string; corridas: number; receitaBruta: number }[]> {
    if (desde) {
      const hoje = this.diaOffset(0);
      return this.read.query(
        `SELECT tenant_id "tenantId", COALESCE(SUM(corridas_total),0)::bigint corridas,
                COALESCE(SUM(receita_bruta),0) "receitaBruta"
         FROM analytics_rollup_diario WHERE dia < $1::date AND dia >= $2::date GROUP BY tenant_id`, [hoje, desde]);
    }
    // Gate 12.1 — do consolidado (1 linha/tenant), sem a linha de REDE.
    return this.read.query(
      `SELECT tenant_id "tenantId", total::bigint corridas, receita_bruta "receitaBruta"
       FROM analytics_hist_consolidado WHERE tenant_id <> '00000000-0000-0000-0000-000000000000'`);
  }

  /** Quantos dias já estão materializados (p/ health / observabilidade). */
  async status(tenantId?: string): Promise<{ dias: number; primeiroDia: string | null; ultimoDia: string | null; ultimaAtualizacao: Date | null }> {
    const [r] = await this.db.query(
      `SELECT COUNT(DISTINCT dia)::int dias, MIN(dia)::text p, MAX(dia)::text u, MAX(updated_at) ua
       FROM analytics_rollup_diario WHERE ($1::uuid IS NULL OR tenant_id = $1)`, [tenantId ?? null]);
    return {
      dias: Number(r?.dias ?? 0),
      primeiroDia: r?.p ? String(r.p).slice(0, 10) : null,
      ultimoDia: r?.u ? String(r.u).slice(0, 10) : null,
      ultimaAtualizacao: r?.ua ?? null,
    };
  }
}
