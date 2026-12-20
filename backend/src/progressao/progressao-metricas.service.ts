import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MetricasMotorista, RegrasAvaliacao } from './progressao.tipos';

export interface MotoristaBase {
  id: string;
  userId: string | null;
  createdAt: Date;
}

// Métricas da progressão, sempre em lote (uma consulta por métrica para N
// motoristas — nunca N+1). Fórmulas (exibidas no app e no painel):
//  • corridas concluídas = FINALIZADA, total da vida do motorista;
//  • nota = média das N avaliações mais recentes recebidas (janelaAvaliacoes);
//  • aceitação = aceitas ÷ (aceitas + recusadas + expiradas) na janela de dias.
//    "Aceitas" inclui a corrida que ele aceitou e depois devolveu à busca
//    (RIDE_REDISPATCHED) — ele aceitou; a desistência conta no cancelamento.
//    Oferta perdida para outro motorista (oferta aberta) não conta;
//  • cancelamento = (canceladas pelo motorista + desistências redespachadas) ÷ aceitas;
//  • taxa com amostra abaixo de `minAmostraTaxas` = null (ainda não cobrada).
@Injectable()
export class ProgressaoMetricasService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async calcular(
    tenantId: string, motoristas: MotoristaBase[], aval: RegrasAvaliacao, inicioCiclo: string, pontosPorCorrida: number,
  ): Promise<Map<string, MetricasMotorista>> {
    const resultado = new Map<string, MetricasMotorista>();
    if (motoristas.length === 0) return resultado;
    const ids = motoristas.map((m) => m.id);
    const desde = new Date(Date.now() - aval.janelaDias * 86_400_000);

    const [concluidas, ciclo, aceitas, desistencias, recusas, notas] = await Promise.all([
      this.ds.query(
        `SELECT motorista_id::text AS id, COUNT(*)::int AS n FROM corridas
          WHERE tenant_id = $1 AND status = 'FINALIZADA' AND motorista_id = ANY($2::uuid[]) GROUP BY motorista_id`,
        [tenantId, ids],
      ),
      this.ds.query(
        `SELECT motorista_id::text AS id, COUNT(*)::int AS n FROM corridas
          WHERE tenant_id = $1 AND status = 'FINALIZADA' AND motorista_id = ANY($2::uuid[]) AND finalizado_at >= $3::date
          GROUP BY motorista_id`,
        [tenantId, ids, inicioCiclo],
      ),
      this.ds.query(
        `SELECT motorista_id::text AS id, COUNT(*)::int AS aceitas,
                COUNT(*) FILTER (WHERE status = 'CANCELADA' AND cancelamento_motivo = 'MOTORISTA_CANCELOU')::int AS canceladas
           FROM corridas
          WHERE tenant_id = $1 AND motorista_id = ANY($2::uuid[]) AND aceito_at >= $3
          GROUP BY motorista_id`,
        [tenantId, ids, desde],
      ),
      this.ds.query(
        `SELECT metadata->>'motoristaAnterior' AS id, COUNT(*)::int AS n FROM ride_events
          WHERE tenant_id::text = $1::text AND event = 'RIDE_REDISPATCHED' AND created_at >= $3
            AND metadata->>'motoristaAnterior' = ANY($2::text[])
          GROUP BY 1`,
        [tenantId, ids, desde],
      ),
      this.ds.query(
        `SELECT x.mid AS id, COUNT(*)::int AS n
           FROM corridas c
           CROSS JOIN LATERAL (
             SELECT jsonb_array_elements_text(COALESCE(c.motoristas_recusaram, '[]'::jsonb)) AS mid
             UNION
             SELECT jsonb_array_elements_text(COALESCE(c.motoristas_expiraram, '[]'::jsonb))
           ) x
          WHERE c.tenant_id = $1 AND c.created_at >= $3 AND x.mid = ANY($2::text[])
            AND c.motorista_id::text IS DISTINCT FROM x.mid
            AND NOT EXISTS (
              SELECT 1 FROM ride_events e
               WHERE e.ride_id::text = c.id::text AND e.event = 'RIDE_REDISPATCHED' AND e.metadata->>'motoristaAnterior' = x.mid)
          GROUP BY x.mid`,
        [tenantId, ids, desde],
      ),
      this.ds.query(
        `SELECT r.to_user_id::text AS uid, AVG(r.score)::float AS nota, COUNT(*)::int AS n
           FROM (
             SELECT to_user_id, score, ROW_NUMBER() OVER (PARTITION BY to_user_id ORDER BY created_at DESC) AS rn
               FROM ratings
              WHERE target = 'DRIVER' AND to_user_id::text = ANY($1::text[])
           ) r
          WHERE r.rn <= $2
          GROUP BY r.to_user_id`,
        [motoristas.map((m) => m.userId).filter(Boolean), aval.janelaAvaliacoes],
      ),
    ]);

    const mapa = (rows: Array<{ id: string; n: number }>) => new Map(rows.map((r) => [r.id, Number(r.n)]));
    const mConcluidas = mapa(concluidas);
    const mCiclo = mapa(ciclo);
    const mDesist = mapa(desistencias);
    const mRecusas = mapa(recusas);
    const mAceitas = new Map<string, { aceitas: number; canceladas: number }>(
      aceitas.map((r: any) => [r.id, { aceitas: Number(r.aceitas), canceladas: Number(r.canceladas) }]),
    );
    const mNotas = new Map<string, { nota: number; n: number }>(notas.map((r: any) => [r.uid, { nota: Number(r.nota), n: Number(r.n) }]));

    const pct = (n: number, d: number) => +((n / d) * 100).toFixed(1);
    for (const m of motoristas) {
      const desist = mDesist.get(m.id) ?? 0;
      const a = mAceitas.get(m.id) ?? { aceitas: 0, canceladas: 0 };
      const aceitasTotal = a.aceitas + desist;
      const recusadas = mRecusas.get(m.id) ?? 0;
      const respondidas = aceitasTotal + recusadas;
      const nota = m.userId ? mNotas.get(m.userId) : undefined;
      const pontos = (mCiclo.get(m.id) ?? 0) * pontosPorCorrida;
      resultado.set(m.id, {
        corridasConcluidas: mConcluidas.get(m.id) ?? 0,
        nota: nota ? +nota.nota.toFixed(2) : null,
        avaliacoes: nota?.n ?? 0,
        aceitacaoPct: respondidas > 0 && respondidas >= aval.minAmostraTaxas ? pct(aceitasTotal, respondidas) : null,
        ofertasRespondidas: respondidas,
        cancelamentoPct: aceitasTotal > 0 && aceitasTotal >= aval.minAmostraTaxas ? pct(a.canceladas + desist, aceitasTotal) : null,
        corridasAceitas: aceitasTotal,
        diasPlataforma: Math.max(0, Math.floor((Date.now() - new Date(m.createdAt).getTime()) / 86_400_000)),
        pontosCiclo: +pontos.toFixed(2),
      });
    }
    return resultado;
  }

  /** Corridas concluídas desde cada aviso (chave `motoristaId|epochMs`). */
  async corridasDesde(tenantId: string, pares: Array<{ motoristaId: string; desde: Date }>): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (pares.length === 0) return out;
    const rows: Array<{ mid: string; desde: Date; n: number }> = await this.ds.query(
      `SELECT g.mid::text AS mid, g.desde, COUNT(c.id)::int AS n
         FROM unnest($2::uuid[], $3::timestamptz[]) AS g(mid, desde)
         LEFT JOIN corridas c ON c.tenant_id = $1 AND c.motorista_id = g.mid AND c.status = 'FINALIZADA' AND c.finalizado_at >= g.desde
        GROUP BY g.mid, g.desde`,
      [tenantId, pares.map((p) => p.motoristaId), pares.map((p) => p.desde)],
    );
    for (const r of rows) out.set(`${r.mid}|${new Date(r.desde).getTime()}`, Number(r.n));
    return out;
  }
}
