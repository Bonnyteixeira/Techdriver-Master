import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Final Mapa de Calor — elimina o COUNT(DISTINCT) em runtime.
//
// Até aqui os KPIs "motoristas envolvidos" / "passageiros envolvidos" numa
// janela eram um COUNT(DISTINCT motorista_id/passageiro_id) sobre `corridas`
// no caminho quente do endpoint. Agora:
//
//   heatmap_daily_uniques   — 1 linha por (tenant, dia). DISTINCT exato do dia,
//                             calculado pelo ENGINE no recompute (não runtime).
//   heatmap_window_uniques  — 1 linha por (tenant, janela_dias ∈ {7,15,30,90}).
//                             DISTINCT exato da janela móvel trailing, calculado
//                             pelo ENGINE 1×/dia. O endpoint lê daqui para as
//                             janelas padrão da UI; janela custom cai em
//                             SUM(daily) (cota superior, marcada em meta).
//
// Cache derivado / reconstruível pelo backfill. Aditiva e reversível.
export class GateFinalHeatmapUniques1700000137000 implements MigrationInterface {
  name = 'GateFinalHeatmapUniques1700000137000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS heatmap_daily_uniques (
        tenant_id           uuid    NOT NULL,
        dia                 date    NOT NULL,
        motoristas_unicos   int     NOT NULL DEFAULT 0,
        passageiros_unicos  int     NOT NULL DEFAULT 0,
        corridas            int     NOT NULL DEFAULT 0,
        updated_at          timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (tenant_id, dia)
      )
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS idx_heatmap_daily_uniques_dia ON heatmap_daily_uniques (dia)`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS heatmap_window_uniques (
        tenant_id           uuid     NOT NULL,
        janela_dias         smallint NOT NULL,
        motoristas_unicos   int      NOT NULL DEFAULT 0,
        passageiros_unicos  int      NOT NULL DEFAULT 0,
        computed_at         timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (tenant_id, janela_dias)
      )
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS heatmap_window_uniques`);
    await q.query(`DROP TABLE IF EXISTS heatmap_daily_uniques`);
  }
}
