import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate 12.1 (FASE 2 — "1 endpoint = 1 leitura principal").
//
// analytics_hist_consolidado — 1 linha por tenant (+ 1 linha de REDE, sentinela
// UUID-zero) com TUDO que os dashboards precisam do histórico do rollup já
// consolidado: escalares, distribuições jsonb, séries, contagem do mês e por
// dia-da-semana. Antes, getExecutivo fazia ~9 queries em analytics_rollup_diario
// (somaHistorico + contarMesAteOntem); agora faz 1 SELECT de 1 linha.
//
// Recomputado pelo job de snapshot (30s) via GROUP BY sobre o rollup — barato
// (O(dias × tenants), ~912k linhas → 500 grupos em escala nacional).
export class Gate121HistConsolidado1700000132000 implements MigrationInterface {
  name = 'Gate121HistConsolidado1700000132000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS analytics_hist_consolidado (
        tenant_id            uuid    NOT NULL PRIMARY KEY,  -- 00000000-... = REDE
        total                bigint  NOT NULL DEFAULT 0,
        finalizadas          bigint  NOT NULL DEFAULT 0,
        canceladas           bigint  NOT NULL DEFAULT 0,
        aceitas              bigint  NOT NULL DEFAULT 0,
        com_motorista        bigint  NOT NULL DEFAULT 0,
        receita_bruta        numeric(18,2) NOT NULL DEFAULT 0,
        receita_liquida      numeric(18,2) NOT NULL DEFAULT 0,
        espera_soma_min      numeric(18,4) NOT NULL DEFAULT 0,
        espera_count         bigint  NOT NULL DEFAULT 0,
        embarque_soma_min    numeric(18,4) NOT NULL DEFAULT 0,
        embarque_count       bigint  NOT NULL DEFAULT 0,
        viagem_soma_min      numeric(18,4) NOT NULL DEFAULT 0,
        viagem_count         bigint  NOT NULL DEFAULT 0,
        por_status           jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_hora             jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_forma_pagamento  jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_metodo_corrida   jsonb   NOT NULL DEFAULT '{}'::jsonb,
        cancelamento_motivos jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_dia_semana       jsonb   NOT NULL DEFAULT '{}'::jsonb,  -- {"0": n, ... 6}
        receita_por_dia      jsonb   NOT NULL DEFAULT '[]'::jsonb,  -- [{dia,valor}] últimos 14
        corridas_por_dia     jsonb   NOT NULL DEFAULT '[]'::jsonb,
        receita_por_mes      jsonb   NOT NULL DEFAULT '[]'::jsonb,  -- [{mes,valor}] últimos 6
        mes_total            bigint  NOT NULL DEFAULT 0,
        mes_finalizadas      bigint  NOT NULL DEFAULT 0,
        mes_canceladas       bigint  NOT NULL DEFAULT 0,
        updated_at           timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS analytics_hist_consolidado`);
  }
}
