import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate 11 — Analytics Rollup Engine. Tabela de sumarização diária por tenant.
// Aditiva e reversível. Não toca `corridas`/`payments` — só cria a nova tabela
// e um índice de apoio ao backfill/consulta por dia.
export class Gate11AnalyticsRollup1700000130000 implements MigrationInterface {
  name = 'Gate11AnalyticsRollup1700000130000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS analytics_rollup_diario (
        tenant_id             uuid    NOT NULL,
        dia                   date    NOT NULL,
        corridas_total        int     NOT NULL DEFAULT 0,
        corridas_finalizadas  int     NOT NULL DEFAULT 0,
        corridas_canceladas   int     NOT NULL DEFAULT 0,
        corridas_aceitas      int     NOT NULL DEFAULT 0,
        corridas_com_motorista int    NOT NULL DEFAULT 0,
        por_status            jsonb   NOT NULL DEFAULT '{}'::jsonb,
        receita_bruta         numeric(16,2) NOT NULL DEFAULT 0,
        receita_liquida       numeric(16,2) NOT NULL DEFAULT 0,
        espera_soma_min       numeric(16,4) NOT NULL DEFAULT 0,
        espera_count          int     NOT NULL DEFAULT 0,
        embarque_soma_min     numeric(16,4) NOT NULL DEFAULT 0,
        embarque_count        int     NOT NULL DEFAULT 0,
        viagem_soma_min       numeric(16,4) NOT NULL DEFAULT 0,
        viagem_count          int     NOT NULL DEFAULT 0,
        por_hora              jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_forma_pagamento   jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_metodo_corrida    jsonb   NOT NULL DEFAULT '{}'::jsonb,
        cancelamento_motivos  jsonb   NOT NULL DEFAULT '{}'::jsonb,
        updated_at            timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT pk_analytics_rollup_diario PRIMARY KEY (tenant_id, dia),
        -- receita_liquida (SUM platform_fee do dia) NÃO entra aqui: em dia de
        -- subsídio/promoção pesada ou muitos estornos a taxa líquida da
        -- plataforma pode fechar negativa — é dado real, não corrupção. Travar
        -- isso abortava o backfill inteiro (txn por dia) num único dia ruim.
        -- receita_bruta (SUM amount, GMV) essa sim nunca é negativa.
        CONSTRAINT chk_ard_nao_negativo CHECK (
          corridas_total >= 0 AND corridas_finalizadas >= 0 AND corridas_canceladas >= 0
          AND corridas_aceitas >= 0 AND receita_bruta >= 0
          AND espera_count >= 0 AND embarque_count >= 0 AND viagem_count >= 0
        ),
        CONSTRAINT chk_ard_coerente CHECK (
          corridas_finalizadas + corridas_canceladas <= corridas_total
          AND corridas_aceitas <= corridas_total
        )
      )
    `);
    // Consulta por período (dia >= X) e varredura de rede (todos os tenants por dia).
    await q.query(`CREATE INDEX IF NOT EXISTS idx_ard_dia ON analytics_rollup_diario (dia)`);
    // Suporte ao backfill: varrer corridas/payments por faixa de created_at.
    await q.query(`CREATE INDEX IF NOT EXISTS idx_corridas_created_brin ON corridas USING brin (created_at)`);
    await q.query(`CREATE INDEX IF NOT EXISTS idx_payments_created_brin ON payments USING brin (created_at)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS idx_payments_created_brin`);
    await q.query(`DROP INDEX IF EXISTS idx_corridas_created_brin`);
    await q.query(`DROP TABLE IF EXISTS analytics_rollup_diario`);
  }
}
