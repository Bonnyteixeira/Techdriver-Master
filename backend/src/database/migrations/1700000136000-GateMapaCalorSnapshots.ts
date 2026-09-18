import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Mapa de Calor Enterprise — arquitetura de snapshots agregados.
//
// GET /corridas/heatmap agregava direto sobre `corridas` (milhões de linhas a
// escala nacional): 100k ok, 1M com P95 > 4s. Este gate materializa a demanda
// geográfica em `heatmap_snapshots` — grade fixa de células (~5,5 km), uma
// linha por (tenant, célula, dia, hora). O endpoint lê snapshots + só o dia
// corrente ao vivo (poucos milhares de linhas), nunca a operação inteira.
//
// Duas naturezas de linha na MESMA tabela (o prompt pediu tabela única):
//   1. Linha de CÉLULA   — cell_lat/cell_lng preenchidos, hora 0..23.
//      Alimenta o blob de calor + volume por região + pico de hora/dia.
//   2. Linha de TOTAL DO DIA — cell_lat/cell_lng NULL, hora = -1.
//      Contagens DISTINCT exatas de motoristas/passageiros por (tenant, dia)
//      — que não podem ser somadas a partir das células sem dupla contagem.
//
// Cache derivado / reconstruível pelo backfill — NÃO é livro-razão. Aditiva e
// reversível.
export class GateMapaCalorSnapshots1700000136000 implements MigrationInterface {
  name = 'GateMapaCalorSnapshots1700000136000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS heatmap_snapshots (
        id                     uuid          NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
        tenant_id              uuid          NOT NULL,
        cell_lat               numeric(6,2),
        cell_lng               numeric(6,2),
        data_referencia        date          NOT NULL,
        hora_referencia        smallint      NOT NULL DEFAULT -1,
        corridas               int           NOT NULL DEFAULT 0,
        corridas_finalizadas   int           NOT NULL DEFAULT 0,
        corridas_canceladas    int           NOT NULL DEFAULT 0,
        corridas_em_andamento  int           NOT NULL DEFAULT 0,
        motoristas             int           NOT NULL DEFAULT 0,
        passageiros            int           NOT NULL DEFAULT 0,
        receita                numeric(16,2) NOT NULL DEFAULT 0,
        created_at             timestamptz   NOT NULL DEFAULT now(),
        updated_at             timestamptz   NOT NULL DEFAULT now()
      )
    `);

    // Chave de idempotência do engine (ON CONFLICT). COALESCE nos NULLs de
    // célula para que a linha de "total do dia" (cell NULL) também seja única.
    await q.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_heatmap_snapshots_grain
        ON heatmap_snapshots (
          tenant_id,
          (COALESCE(cell_lat, -999)),
          (COALESCE(cell_lng, -999)),
          data_referencia,
          hora_referencia
        )
    `);
    // Caminho de leitura do endpoint: janela de datas por tenant, e rede toda.
    await q.query(`CREATE INDEX IF NOT EXISTS idx_heatmap_snapshots_tenant_data ON heatmap_snapshots (tenant_id, data_referencia)`);
    await q.query(`CREATE INDEX IF NOT EXISTS idx_heatmap_snapshots_data ON heatmap_snapshots (data_referencia)`);
    // Só linhas de célula (blob de calor) — evita varrer as linhas de total.
    await q.query(`
      CREATE INDEX IF NOT EXISTS idx_heatmap_snapshots_celulas
        ON heatmap_snapshots (tenant_id, data_referencia)
        WHERE cell_lat IS NOT NULL
    `);

    // Cursor do backfill / reconciliação (mesma ideia do rollup de Analytics).
    await q.query(`
      CREATE TABLE IF NOT EXISTS heatmap_snapshot_meta (
        id                smallint     NOT NULL DEFAULT 1 PRIMARY KEY,
        ultimo_backfill   timestamptz,
        ultimo_dia        date,
        ultima_reconciliacao_ok boolean,
        CONSTRAINT heatmap_snapshot_meta_singleton CHECK (id = 1)
      )
    `);
    await q.query(`INSERT INTO heatmap_snapshot_meta (id) VALUES (1) ON CONFLICT DO NOTHING`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS heatmap_snapshot_meta`);
    await q.query(`DROP TABLE IF EXISTS heatmap_snapshots`);
  }
}
