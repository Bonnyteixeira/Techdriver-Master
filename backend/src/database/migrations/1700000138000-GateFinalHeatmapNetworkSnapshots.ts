import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Final Mapa de Calor — elimina a agregação de milhares de tenants em
// runtime no Modo 1 (Rede Completa). Medido ao vivo (escala-5000.ts, tier 100
// franquias / 1,13M corridas): Modo 1 lendo heatmap_snapshots direto violava o
// SLA (P95 520ms / conc-20 566ms) porque GROUP BY tenant_id+célula+hora varre
// linhas proporcionais ao Nº DE TENANTS da rede inteira a cada request.
//
// heatmap_network_snapshots é escrito 1×/dia pelo ENGINE (nunca em runtime),
// rolando heatmap_snapshots já materializado para 4 granularidades na MESMA
// tabela (o padrão já usado em heatmap_snapshots para a linha de total):
//
//   A) célula de REDE   — tenant_id NULL, cell SET, hora 0..23
//      → blob de calor da rede inteira, JÁ colapsado entre tenants na escrita.
//   B) total de REDE    — tenant_id NULL, cell NULL, hora = -1
//      → regiões ativas (COUNT DISTINCT tenant) + totais da rede no dia.
//   C) total por tenant — tenant_id SET,  cell NULL, hora = -1
//      → cópia da linha de total do tenant em heatmap_snapshots + o centróide
//        do dia pré-somado (centro_lat_soma/centro_lng_soma/centro_peso), pra
//        o card de franquia no mapa de rede não precisar tocar as células.
//   D) hora por tenant  — tenant_id SET,  cell NULL, hora 0..23
//      → pico de horário por franquia sem escanear a dimensão de célula.
//
// Custo de escrita: O(tenants × células × horas) 1×/dia (mesmo custo que já
// existia). Custo de leitura do Modo 1: O(células de rede × dias) pra pontos +
// O(tenants × dias) pra lista de franquias — nenhum dos dois cresce com o
// produto tenants×células×horas por requisição.
//
// Aditiva e reversível; reconstruível a qualquer momento por
// HeatmapSnapshotEngine.recomputarRede (chamado a partir de recomputarDia).
export class GateFinalHeatmapNetworkSnapshots1700000138000 implements MigrationInterface {
  name = 'GateFinalHeatmapNetworkSnapshots1700000138000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS heatmap_network_snapshots (
        id                  uuid          NOT NULL DEFAULT uuid_generate_v4() PRIMARY KEY,
        tenant_id           uuid,
        cell_lat            numeric(6,2),
        cell_lng            numeric(6,2),
        data_referencia     date          NOT NULL,
        hora_referencia     smallint      NOT NULL DEFAULT -1,
        corridas            int           NOT NULL DEFAULT 0,
        corridas_finalizadas int          NOT NULL DEFAULT 0,
        corridas_canceladas  int          NOT NULL DEFAULT 0,
        receita             numeric(16,2) NOT NULL DEFAULT 0,
        regioes_ativas      int,
        centro_lat_soma     double precision NOT NULL DEFAULT 0,
        centro_lng_soma     double precision NOT NULL DEFAULT 0,
        centro_peso         int           NOT NULL DEFAULT 0,
        created_at          timestamptz   NOT NULL DEFAULT now(),
        updated_at          timestamptz   NOT NULL DEFAULT now()
      )
    `);

    // Idempotência do engine (DELETE+INSERT por dia, sob advisory lock — mesmo
    // padrão de heatmap_snapshots). COALESCE nos NULLs pra distinguir as 4
    // naturezas de linha na mesma chave.
    await q.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_heatmap_network_snapshots_grain
        ON heatmap_network_snapshots (
          (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid)),
          (COALESCE(cell_lat, -999)),
          (COALESCE(cell_lng, -999)),
          data_referencia,
          hora_referencia
        )
    `);

    // Leitura do Modo 1 — células de rede (blob de calor), sem dimensão de tenant.
    await q.query(`
      CREATE INDEX IF NOT EXISTS idx_heatmap_network_snapshots_celulas
        ON heatmap_network_snapshots (data_referencia, hora_referencia)
        WHERE tenant_id IS NULL AND cell_lat IS NOT NULL
    `);
    // Leitura do Modo 1 — lista de franquias (totais + centróide + pico).
    await q.query(`
      CREATE INDEX IF NOT EXISTS idx_heatmap_network_snapshots_tenant_dia
        ON heatmap_network_snapshots (tenant_id, data_referencia)
        WHERE tenant_id IS NOT NULL
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS idx_heatmap_network_snapshots_data ON heatmap_network_snapshots (data_referencia)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS heatmap_network_snapshots`);
  }
}
