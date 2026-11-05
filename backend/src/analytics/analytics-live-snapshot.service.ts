import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AnalyticsLiveSnapshot } from './entities/analytics-live-snapshot.entity';

// Gate 12.1 — o "dia corrente" de Analytics + contadores operacionais,
// materializados numa tabela de 1 linha/tenant, atualizada a cada 30s.
//
// Antes: cada request de dashboard fazia hojeAoVivo() (6-8 queries em corridas/
// payments de hoje) + fan-out para MotoristasService.getStats +
// PassageirosService.getStats + TrackingService.getDriversOnline.
// Agora: 1 leitura indexada (por tenant) ou 1 SUM sobre ~500 linhas (rede).

export interface LiveAgg {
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
  motoristasAtivos: number;
  motoristasOnline: number;
  motoristasTotal: number;
  avaliacaoMedia: number;
  passageirosAtivos: number;
  passageirosTotal: number;
  corridasAndamento: number;
  atualizadoEm: Date | null;
}

const ZERO: LiveAgg = {
  total: 0, finalizadas: 0, canceladas: 0, aceitas: 0, comMotorista: 0,
  receitaBruta: 0, receitaLiquida: 0,
  esperaSoma: 0, esperaCount: 0, embarqueSoma: 0, embarqueCount: 0, viagemSoma: 0, viagemCount: 0,
  porStatus: {}, porHora: {}, porFormaPagamento: {}, porMetodoCorrida: {}, cancelamentoMotivos: {},
  motoristasAtivos: 0, motoristasOnline: 0, motoristasTotal: 0, avaliacaoMedia: 0,
  passageirosAtivos: 0, passageirosTotal: 0, corridasAndamento: 0, atualizadoEm: null,
};

@Injectable()
export class AnalyticsLiveSnapshotService {
  private readonly logger = new Logger('AnalyticsLiveSnapshot');

  constructor(
    @InjectRepository(AnalyticsLiveSnapshot)
    private readonly repo: Repository<AnalyticsLiveSnapshot>,
  ) {}

  private get db() {
    return this.repo.manager;
  }

  private hoje(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private mergeJson(a: Record<string, number> = {}, b: Record<string, number> = {}): Record<string, number> {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + Number(v);
    return out;
  }
  private mergeHora(
    a: Record<string, { total: number; aceitas: number }> = {},
    b: Record<string, { total: number; aceitas: number }> = {},
  ): Record<string, { total: number; aceitas: number }> {
    const out: Record<string, { total: number; aceitas: number }> = {};
    for (const [k, v] of Object.entries(a)) out[k] = { total: v.total, aceitas: v.aceitas };
    for (const [k, v] of Object.entries(b)) out[k] = { total: (out[k]?.total ?? 0) + v.total, aceitas: (out[k]?.aceitas ?? 0) + v.aceitas };
    return out;
  }

  private rowToAgg(r: AnalyticsLiveSnapshot | undefined): LiveAgg {
    if (!r) return { ...ZERO };
    return {
      total: r.corridasTotal, finalizadas: r.corridasFinalizadas, canceladas: r.corridasCanceladas,
      aceitas: r.corridasAceitas, comMotorista: r.corridasComMotorista,
      receitaBruta: Number(r.receitaBruta), receitaLiquida: Number(r.receitaLiquida),
      esperaSoma: Number(r.esperaSomaMin), esperaCount: r.esperaCount,
      embarqueSoma: Number(r.embarqueSomaMin), embarqueCount: r.embarqueCount,
      viagemSoma: Number(r.viagemSomaMin), viagemCount: r.viagemCount,
      porStatus: r.porStatus ?? {}, porHora: r.porHora ?? {},
      porFormaPagamento: r.porFormaPagamento ?? {}, porMetodoCorrida: r.porMetodoCorrida ?? {},
      cancelamentoMotivos: r.cancelamentoMotivos ?? {},
      motoristasAtivos: r.motoristasAtivos, motoristasOnline: r.motoristasOnline,
      motoristasTotal: r.motoristasTotal, avaliacaoMedia: Number(r.avaliacaoMedia),
      passageirosAtivos: r.passageirosAtivos, passageirosTotal: r.passageirosTotal,
      corridasAndamento: r.corridasAndamento,
      atualizadoEm: r.updatedAt ?? null,
    };
  }

  /** Agregado do dia corrente + contadores. tenantId omitido = rede (SUM das linhas). */
  async get(tenantId?: string): Promise<LiveAgg> {
    const hoje = this.hoje();
    if (tenantId) {
      const row = await this.repo.findOne({ where: { tenantId } });
      // linha de ONTEM (virada de dia antes do próximo refresh) não conta como "hoje"
      return row && row.dia === hoje ? this.rowToAgg(row) : { ...ZERO, ...this.contadoresDe(row) };
    }
    const rows = await this.repo.find();
    let avSoma = 0; let avPeso = 0;
    const agg = rows.reduce<LiveAgg>((acc, r) => {
      const doDia = r.dia === hoje;
      const a = this.rowToAgg(r);
      avSoma += a.avaliacaoMedia * a.motoristasTotal;
      avPeso += a.motoristasTotal;
      return {
        total: acc.total + (doDia ? a.total : 0),
        finalizadas: acc.finalizadas + (doDia ? a.finalizadas : 0),
        canceladas: acc.canceladas + (doDia ? a.canceladas : 0),
        aceitas: acc.aceitas + (doDia ? a.aceitas : 0),
        comMotorista: acc.comMotorista + (doDia ? a.comMotorista : 0),
        receitaBruta: acc.receitaBruta + (doDia ? a.receitaBruta : 0),
        receitaLiquida: acc.receitaLiquida + (doDia ? a.receitaLiquida : 0),
        esperaSoma: acc.esperaSoma + (doDia ? a.esperaSoma : 0),
        esperaCount: acc.esperaCount + (doDia ? a.esperaCount : 0),
        embarqueSoma: acc.embarqueSoma + (doDia ? a.embarqueSoma : 0),
        embarqueCount: acc.embarqueCount + (doDia ? a.embarqueCount : 0),
        viagemSoma: acc.viagemSoma + (doDia ? a.viagemSoma : 0),
        viagemCount: acc.viagemCount + (doDia ? a.viagemCount : 0),
        porStatus: doDia ? this.mergeJson(acc.porStatus, a.porStatus) : acc.porStatus,
        porHora: doDia ? this.mergeHora(acc.porHora, a.porHora) : acc.porHora,
        porFormaPagamento: doDia ? this.mergeJson(acc.porFormaPagamento, a.porFormaPagamento) : acc.porFormaPagamento,
        porMetodoCorrida: doDia ? this.mergeJson(acc.porMetodoCorrida, a.porMetodoCorrida) : acc.porMetodoCorrida,
        cancelamentoMotivos: doDia ? this.mergeJson(acc.cancelamentoMotivos, a.cancelamentoMotivos) : acc.cancelamentoMotivos,
        motoristasAtivos: acc.motoristasAtivos + a.motoristasAtivos,
        motoristasOnline: acc.motoristasOnline + a.motoristasOnline,
        motoristasTotal: acc.motoristasTotal + a.motoristasTotal,
        avaliacaoMedia: acc.avaliacaoMedia, // recalculado abaixo (ponderado)
        passageirosAtivos: acc.passageirosAtivos + a.passageirosAtivos,
        passageirosTotal: acc.passageirosTotal + a.passageirosTotal,
        corridasAndamento: acc.corridasAndamento + a.corridasAndamento,
        atualizadoEm: !acc.atualizadoEm || (r.updatedAt && r.updatedAt < acc.atualizadoEm) ? r.updatedAt : acc.atualizadoEm,
      };
    }, { ...ZERO });
    agg.avaliacaoMedia = avPeso > 0 ? +(avSoma / avPeso).toFixed(2) : 0;
    return agg;
  }

  private contadoresDe(row: AnalyticsLiveSnapshot | undefined) {
    return {
      motoristasAtivos: row?.motoristasAtivos ?? 0,
      motoristasOnline: row?.motoristasOnline ?? 0,
      motoristasTotal: row?.motoristasTotal ?? 0,
      avaliacaoMedia: Number(row?.avaliacaoMedia ?? 0),
      passageirosAtivos: row?.passageirosAtivos ?? 0,
      passageirosTotal: row?.passageirosTotal ?? 0,
      corridasAndamento: row?.corridasAndamento ?? 0,
      atualizadoEm: row?.updatedAt ?? null,
    };
  }

  /**
   * Recomputa o snapshot de TODOS os tenants numa passada só. Chamado pelo job
   * a cada 30s. Aggregações rasas (só "hoje" + contadores de status atual),
   * baratas mesmo em escala nacional (~274 corridas/tenant/dia).
   */
  async refresh(): Promise<{ tenants: number; ms: number }> {
    const t0 = Date.now();
    const hoje = this.hoje();

    await this.db.query(
      `INSERT INTO analytics_live_snapshot (
         tenant_id, dia,
         corridas_total, corridas_finalizadas, corridas_canceladas, corridas_aceitas, corridas_com_motorista,
         por_status, receita_bruta, receita_liquida,
         espera_soma_min, espera_count, embarque_soma_min, embarque_count, viagem_soma_min, viagem_count,
         por_hora, por_forma_pagamento, por_metodo_corrida, cancelamento_motivos,
         motoristas_ativos, motoristas_online, motoristas_total, avaliacao_media,
         passageiros_ativos, passageiros_total, corridas_andamento, updated_at)
       SELECT
         t.id, $1::date,
         COALESCE(cor.total,0), COALESCE(cor.fin,0), COALESCE(cor.can,0), COALESCE(cor.aceitas,0), COALESCE(cor.com_mot,0),
         COALESCE(ps.j,'{}'::jsonb), COALESCE(pay.bruta,0), COALESCE(pay.liquida,0),
         COALESCE(cor.espera_soma,0), COALESCE(cor.espera_cnt,0),
         COALESCE(cor.embarque_soma,0), COALESCE(cor.embarque_cnt,0),
         COALESCE(cor.viagem_soma,0), COALESCE(cor.viagem_cnt,0),
         COALESCE(ph.j,'{}'::jsonb), COALESCE(pf.j,'{}'::jsonb), COALESCE(pm.j,'{}'::jsonb), COALESCE(cm.j,'{}'::jsonb),
         COALESCE(ma.ativos,0), COALESCE(mo.n,0), COALESCE(ma.total,0), COALESCE(ma.rating,0),
         COALESCE(pa.ativos,0), COALESCE(pa.total,0), COALESCE(cand.n,0), now()
       FROM tenants t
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
         FROM corridas WHERE created_at >= $1::date GROUP BY tenant_id
       ) cor ON cor.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, jsonb_object_agg(s, n) j FROM (
           SELECT tenant_id, status::text s, COUNT(*)::int n FROM corridas WHERE created_at >= $1::date GROUP BY tenant_id, status
         ) x GROUP BY tenant_id
       ) ps ON ps.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, jsonb_object_agg(h::text, jsonb_build_object('total', total, 'aceitas', aceitas)) j FROM (
           SELECT tenant_id, EXTRACT(HOUR FROM created_at)::int h,
             COUNT(*)::int total, COUNT(*) FILTER (WHERE aceito_at IS NOT NULL)::int aceitas
           FROM corridas WHERE created_at >= $1::date GROUP BY tenant_id, h
         ) x GROUP BY tenant_id
       ) ph ON ph.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, jsonb_object_agg(m, n) j FROM (
           SELECT tenant_id, cancelamento_motivo::text m, COUNT(*)::int n FROM corridas
           WHERE status='CANCELADA' AND cancelamento_motivo IS NOT NULL AND created_at >= $1::date GROUP BY tenant_id, cancelamento_motivo
         ) x GROUP BY tenant_id
       ) cm ON cm.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, jsonb_object_agg(m, n) j FROM (
           SELECT tenant_id, pagamento_metodo::text m, COUNT(*)::int n FROM corridas
           WHERE pagamento_metodo IS NOT NULL AND created_at >= $1::date GROUP BY tenant_id, pagamento_metodo
         ) x GROUP BY tenant_id
       ) pm ON pm.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liquida FROM payments
         WHERE status='APROVADO' AND created_at >= $1::date GROUP BY tenant_id
       ) pay ON pay.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, jsonb_object_agg(method, n) j FROM (
           SELECT tenant_id, method::text method, COUNT(*)::int n FROM payments WHERE created_at >= $1::date GROUP BY tenant_id, method
         ) x GROUP BY tenant_id
       ) pf ON pf.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id,
           COUNT(*) FILTER (WHERE status='ATIVO')::int ativos,
           COUNT(*)::int total,
           COALESCE(AVG(rating) FILTER (WHERE rating > 0),0)::numeric(4,2) rating
         FROM motoristas WHERE deleted_at IS NULL GROUP BY tenant_id
       ) ma ON ma.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COUNT(*) FILTER (WHERE status='ATIVO')::int ativos, COUNT(*)::int total
         FROM passageiros WHERE deleted_at IS NULL GROUP BY tenant_id
       ) pa ON pa.tenant_id = t.id
       LEFT JOIN (
         -- corrida em andamento é sempre recente; o filtro de data deixa usar o
         -- índice de created_at em vez de varrer por status na tabela inteira.
         SELECT tenant_id, COUNT(*)::int n FROM corridas
         WHERE status IN ('MOTORISTA_ACEITO','MOTORISTA_A_CAMINHO','MOTORISTA_CHEGOU','EM_ANDAMENTO')
           AND created_at >= now() - interval '2 days' GROUP BY tenant_id
       ) cand ON cand.tenant_id = t.id
       LEFT JOIN (
         SELECT dl.tenant_id, COUNT(DISTINCT dl.driver_id)::int n
         FROM tracking_locations dl
         JOIN motoristas m ON m.id = dl.driver_id AND m.status='ATIVO' AND m.deleted_at IS NULL
         WHERE dl.recorded_at >= now() - interval '5 minutes'
         GROUP BY dl.tenant_id
       ) mo ON mo.tenant_id = t.id
       WHERE t.deleted_at IS NULL
       ON CONFLICT (tenant_id) DO UPDATE SET
         dia = EXCLUDED.dia,
         corridas_total = EXCLUDED.corridas_total, corridas_finalizadas = EXCLUDED.corridas_finalizadas,
         corridas_canceladas = EXCLUDED.corridas_canceladas, corridas_aceitas = EXCLUDED.corridas_aceitas,
         corridas_com_motorista = EXCLUDED.corridas_com_motorista, por_status = EXCLUDED.por_status,
         receita_bruta = EXCLUDED.receita_bruta, receita_liquida = EXCLUDED.receita_liquida,
         espera_soma_min = EXCLUDED.espera_soma_min, espera_count = EXCLUDED.espera_count,
         embarque_soma_min = EXCLUDED.embarque_soma_min, embarque_count = EXCLUDED.embarque_count,
         viagem_soma_min = EXCLUDED.viagem_soma_min, viagem_count = EXCLUDED.viagem_count,
         por_hora = EXCLUDED.por_hora, por_forma_pagamento = EXCLUDED.por_forma_pagamento,
         por_metodo_corrida = EXCLUDED.por_metodo_corrida, cancelamento_motivos = EXCLUDED.cancelamento_motivos,
         motoristas_ativos = EXCLUDED.motoristas_ativos, motoristas_online = EXCLUDED.motoristas_online,
         motoristas_total = EXCLUDED.motoristas_total, avaliacao_media = EXCLUDED.avaliacao_media,
         passageiros_ativos = EXCLUDED.passageiros_ativos, passageiros_total = EXCLUDED.passageiros_total,
         corridas_andamento = EXCLUDED.corridas_andamento,
         updated_at = now()`,
      [hoje],
    );

    // linhas de tenants que sumiram
    await this.db.query(`DELETE FROM analytics_live_snapshot WHERE tenant_id NOT IN (SELECT id FROM tenants WHERE deleted_at IS NULL)`);

    const [{ n }] = await this.db.query(`SELECT COUNT(*)::int n FROM analytics_live_snapshot`);
    const ms = Date.now() - t0;
    return { tenants: Number(n), ms };
  }

  async status(): Promise<{ tenants: number; maisAntigo: Date | null; maisRecente: Date | null; segsDesdeUpdate: number | null }> {
    const [r] = await this.db.query(
      `SELECT COUNT(*)::int n, MIN(updated_at) mn, MAX(updated_at) mx,
              EXTRACT(EPOCH FROM (now() - MIN(updated_at)))::int idade
       FROM analytics_live_snapshot`);
    return {
      tenants: Number(r?.n ?? 0),
      maisAntigo: r?.mn ?? null,
      maisRecente: r?.mx ?? null,
      segsDesdeUpdate: r?.idade == null ? null : Number(r.idade),
    };
  }
}
