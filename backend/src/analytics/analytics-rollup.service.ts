import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AnalyticsRollupDiario } from './entities/analytics-rollup-diario.entity';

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
}

const CORRIDA_DIA_FILTRO = `created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day')`;

@Injectable()
export class AnalyticsRollupService {
  private readonly logger = new Logger('AnalyticsRollup');

  constructor(
    @InjectRepository(AnalyticsRollupDiario)
    private readonly repo: Repository<AnalyticsRollupDiario>,
  ) {}

  private get db() {
    return this.repo.manager;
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
             COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','BUSCANDO_MOTORISTA'))::int aceitas,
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

    const cmp: [string, number, number][] = [
      ['corridas_total', Number(roll.total), Number(cor.total)],
      ['corridas_finalizadas', Number(roll.fin), Number(cor.fin)],
      ['corridas_canceladas', Number(roll.can), Number(cor.can)],
      ['receita_bruta', Number(roll.bruta), Number(pay.bruta)],
      ['receita_liquida', Number(roll.liquida), Number(pay.liquida)],
    ];
    const divergencias = cmp
      .filter(([, r, o]) => Math.abs(r - o) > 0.005)
      .map(([campo, r, o]) => ({ campo, rollup: r, origem: o, delta: +(r - o).toFixed(2), tenantId }));
    return { ok: divergencias.length === 0, divergencias };
  }

  /**
   * Lê o rollup e devolve os agregados consolidados para os endpoints.
   * `desde` limita a janela (undefined = todo o histórico presente no rollup).
   */
  async somaHistorico(tenantId: string | undefined, desde?: string): Promise<HistoricoAgg> {
    const hoje = this.diaOffset(0);
    const cond = `dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)` + (desde ? ` AND dia >= $3::date` : '');
    const params: unknown[] = desde ? [tenantId ?? null, hoje, desde] : [tenantId ?? null, hoje];

    const [esc] = await this.db.query(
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
      const rows = await this.db.query(
        `SELECT key k, SUM((value)::numeric) v
         FROM analytics_rollup_diario r, jsonb_each_text(r.${col})
         WHERE ${cond} GROUP BY key`, params);
      return Object.fromEntries(rows.map((x: any) => [x.k, Number(x.v)])) as Record<string, number>;
    };
    const porHoraRows = await this.db.query(
      `SELECT key h, SUM((value->>'total')::int) t, SUM((value->>'aceitas')::int) a
       FROM analytics_rollup_diario r, jsonb_each(r.por_hora)
       WHERE ${cond} GROUP BY key`, params);
    const porHora: Record<string, { total: number; aceitas: number }> = {};
    for (const x of porHoraRows) porHora[x.h] = { total: Number(x.t), aceitas: Number(x.a) };

    // séries por dia (últimos 14) e por mês (últimos 7) — direto do rollup
    const receitaPorDia = await this.db.query(
      `SELECT to_char(dia,'DD/MM') d, SUM(receita_bruta) v FROM analytics_rollup_diario
       WHERE dia < $2::date AND dia >= $2::date - 14 AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY dia ORDER BY dia`,
      [tenantId ?? null, hoje]);
    const corridasPorDia = await this.db.query(
      `SELECT to_char(dia,'DD/MM') d, SUM(corridas_total) v FROM analytics_rollup_diario
       WHERE dia < $2::date AND dia >= $2::date - 14 AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY dia ORDER BY dia`,
      [tenantId ?? null, hoje]);
    const receitaPorMes = await this.db.query(
      `SELECT to_char(date_trunc('month', dia),'Mon/YY') m, SUM(receita_bruta) v FROM analytics_rollup_diario
       WHERE dia < $2::date AND dia >= $2::date - INTERVAL '7 months' AND ($1::uuid IS NULL OR tenant_id = $1)
       GROUP BY date_trunc('month', dia) ORDER BY date_trunc('month', dia) DESC LIMIT 6`,
      [tenantId ?? null, hoje]);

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
    };
  }

  /** Contagem de corridas no mês corrente (dias fechados no rollup) — o endpoint soma "hoje" por cima. */
  async contarMesAteOntem(tenantId?: string): Promise<{ total: number; finalizadas: number; canceladas: number }> {
    const hoje = this.diaOffset(0);
    const [r] = await this.db.query(
      `SELECT COALESCE(SUM(corridas_total),0)::bigint total,
              COALESCE(SUM(corridas_finalizadas),0)::bigint fin,
              COALESCE(SUM(corridas_canceladas),0)::bigint can
       FROM analytics_rollup_diario
       WHERE dia >= date_trunc('month', $2::date)::date AND dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null, hoje]);
    return { total: Number(r?.total ?? 0), finalizadas: Number(r?.fin ?? 0), canceladas: Number(r?.can ?? 0) };
  }

  /** Corridas por dia da semana (0=Dom … 6=Sáb), do rollup (dias fechados). */
  async porDiaSemana(tenantId?: string): Promise<Record<number, number>> {
    const hoje = this.diaOffset(0);
    const rows = await this.db.query(
      `SELECT EXTRACT(DOW FROM dia)::int dow, COALESCE(SUM(corridas_total),0)::bigint n
       FROM analytics_rollup_diario WHERE dia < $2::date AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
      [tenantId ?? null, hoje]);
    return Object.fromEntries(rows.map((r: any) => [Number(r.dow), Number(r.n)]));
  }

  /**
   * Quebra por franquia (rede) — para getFranquias / getComparativos / receitaPorFranquia.
   * Do rollup (dias fechados); o endpoint soma "hoje" por cima só se precisar.
   */
  async porFranquia(desde?: string): Promise<{ tenantId: string; corridas: number; receitaBruta: number }[]> {
    const hoje = this.diaOffset(0);
    const cond = `dia < $1::date` + (desde ? ` AND dia >= $2::date` : '');
    const params = desde ? [hoje, desde] : [hoje];
    return this.db.query(
      `SELECT tenant_id "tenantId", COALESCE(SUM(corridas_total),0)::bigint corridas,
              COALESCE(SUM(receita_bruta),0) "receitaBruta"
       FROM analytics_rollup_diario WHERE ${cond} GROUP BY tenant_id`, params);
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
