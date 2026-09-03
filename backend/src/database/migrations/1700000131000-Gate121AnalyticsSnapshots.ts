import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate 12.1 — Snapshots enterprise para tirar TODO cálculo do caminho quente
// dos dashboards de Analytics.
//
// analytics_live_snapshot  — 1 linha/tenant, o "dia corrente" já agregado
//   (mesma forma de uma linha de analytics_rollup_diario) + contadores
//   operacionais (motoristas ativos/online, passageiros ativos, corridas em
//   andamento). Atualizada por job a cada 30s. Substitui o hojeAoVivo() ao vivo
//   e o fan-out para Motoristas/Passageiros/Tracking.
//
// controladoria_snapshot   — 1 linha/(escopo, ano, mês). DRE materializada.
//   Mês fechado: cópia estável de controladoria_periodos.snapshot_dre.
//   Mês corrente: recomputada por job a cada 5min. Analytics NUNCA mais roda
//   as ~11 queries do motor de DRE dentro de um request.
//
// Ambas são cache derivado/reconstruível — não são livro-razão. Aditivas e
// reversíveis.
export class Gate121AnalyticsSnapshots1700000131000 implements MigrationInterface {
  name = 'Gate121AnalyticsSnapshots1700000131000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS analytics_live_snapshot (
        tenant_id              uuid    NOT NULL PRIMARY KEY,
        dia                    date    NOT NULL,
        corridas_total         int     NOT NULL DEFAULT 0,
        corridas_finalizadas   int     NOT NULL DEFAULT 0,
        corridas_canceladas    int     NOT NULL DEFAULT 0,
        corridas_aceitas       int     NOT NULL DEFAULT 0,
        corridas_com_motorista int     NOT NULL DEFAULT 0,
        por_status             jsonb   NOT NULL DEFAULT '{}'::jsonb,
        receita_bruta          numeric(16,2) NOT NULL DEFAULT 0,
        receita_liquida        numeric(16,2) NOT NULL DEFAULT 0,
        espera_soma_min        numeric(16,4) NOT NULL DEFAULT 0,
        espera_count           int     NOT NULL DEFAULT 0,
        embarque_soma_min      numeric(16,4) NOT NULL DEFAULT 0,
        embarque_count         int     NOT NULL DEFAULT 0,
        viagem_soma_min        numeric(16,4) NOT NULL DEFAULT 0,
        viagem_count           int     NOT NULL DEFAULT 0,
        por_hora               jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_forma_pagamento    jsonb   NOT NULL DEFAULT '{}'::jsonb,
        por_metodo_corrida     jsonb   NOT NULL DEFAULT '{}'::jsonb,
        cancelamento_motivos   jsonb   NOT NULL DEFAULT '{}'::jsonb,
        motoristas_ativos      int     NOT NULL DEFAULT 0,
        motoristas_online      int     NOT NULL DEFAULT 0,
        motoristas_total       int     NOT NULL DEFAULT 0,
        avaliacao_media        numeric(4,2) NOT NULL DEFAULT 0,
        passageiros_ativos     int     NOT NULL DEFAULT 0,
        passageiros_total      int     NOT NULL DEFAULT 0,
        corridas_andamento     int     NOT NULL DEFAULT 0,
        updated_at             timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_als_nao_negativo CHECK (
          corridas_total >= 0 AND corridas_finalizadas >= 0 AND corridas_canceladas >= 0
          AND corridas_aceitas >= 0 AND receita_bruta >= 0
          AND motoristas_ativos >= 0 AND motoristas_online >= 0 AND passageiros_ativos >= 0
          AND corridas_andamento >= 0
        )
      )
    `);

    // tenant_id = UUID-zero na linha de REDE (evita PK nullable).
    await q.query(`
      CREATE TABLE IF NOT EXISTS controladoria_snapshot (
        escopo         text    NOT NULL,               -- 'TENANT' | 'REDE'
        tenant_id      uuid    NOT NULL,               -- 00000000-... para REDE
        ano            int     NOT NULL,
        mes            int     NOT NULL,
        regime         text    NOT NULL DEFAULT 'competencia',
        fechado        boolean NOT NULL DEFAULT false,  -- true = cópia estável de controladoria_periodos
        dre            jsonb   NOT NULL,                -- DreResultado inteiro
        receita_bruta      numeric(16,2) NOT NULL DEFAULT 0,
        receita_liquida    numeric(16,2) NOT NULL DEFAULT 0,
        resultado_operacional numeric(16,2) NOT NULL DEFAULT 0,
        updated_at     timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT pk_controladoria_snapshot PRIMARY KEY (escopo, tenant_id, ano, mes, regime)
      )
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS idx_controladoria_snapshot_tenant ON controladoria_snapshot (tenant_id, ano, mes)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS controladoria_snapshot`);
    await q.query(`DROP TABLE IF EXISTS analytics_live_snapshot`);
  }
}
