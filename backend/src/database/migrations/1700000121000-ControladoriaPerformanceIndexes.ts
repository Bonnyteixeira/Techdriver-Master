import { MigrationInterface, QueryRunner } from 'typeorm';

// GATE 3 — Controladoria (§54 performance): o motor de agregação da DRE varre
// `wallet_transactions` por tenant + tipo + status + janela de data, e
// `wallet_transactions` não tinha NENHUM índice por tenant_id (só o PK e o
// índice parcial de idempotência). Sem estes índices, cada DRE/fluxo/
// reconciliação faz Seq Scan da tabela inteira — aceitável com poucos
// milhares de linhas, inviável em produção. Também acelera
// WalletsService.resumoFranquia/resumoMatriz/getStats e LiquidacaoService.
// CREATE INDEX CONCURRENTLY não é usado porque migrations rodam em transação;
// em produção com tabela grande, aplicar manualmente com CONCURRENTLY fora do
// horário de pico e depois marcar a migration como executada.
export class ControladoriaPerformanceIndexes1700000121000 implements MigrationInterface {
  name = 'ControladoriaPerformanceIndexes1700000121000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_tenant_type_status_created
        ON wallet_transactions (tenant_id, type, status, created_at)
    `);
    // dreMatriz agrega ROYALTY por reference_type SEM filtro de tenant (rede inteira).
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_type_reftype_status_created
        ON wallet_transactions (type, reference_type, status, created_at)
    `);
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_controladoria_lanc_tenant_tipo_competencia
        ON controladoria_lancamentos (tenant_id, tipo, competencia)
    `);
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_controladoria_lanc_tenant_tipo_data
        ON controladoria_lancamentos (tenant_id, tipo, data)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS idx_wallet_tx_tenant_type_status_created`);
    await qr.query(`DROP INDEX IF EXISTS idx_wallet_tx_type_reftype_status_created`);
    await qr.query(`DROP INDEX IF EXISTS idx_controladoria_lanc_tenant_tipo_competencia`);
    await qr.query(`DROP INDEX IF EXISTS idx_controladoria_lanc_tenant_tipo_data`);
  }
}
