import { MigrationInterface, QueryRunner } from 'typeorm';

// Financial Settlement Engine (fase de hardening pra produção — auditoria
// encontrou que WalletsService.credit() nunca era chamado a partir de um
// pagamento aprovado, ou seja, nenhuma corrida paga creditava carteira
// nenhuma). A trava de idempotência em código (WalletsService.creditSettlement/
// reverseSettlement) sozinha tem uma janela de corrida entre o SELECT de
// checagem e o INSERT — este índice único parcial é quem de fato garante,
// no nível do banco, que o mesmo pagamento nunca gera duas liquidações (nem
// dois estornos) pra mesma carteira, mesmo sob concorrência real (ex.: dois
// webhooks do mesmo gateway reentregues quase simultaneamente).
// Parcial (WHERE reference_id IS NOT NULL) porque transações administrativas
// antigas (ajuste manual, saque) não tinham referenceId e não devem ser
// afetadas por esta regra.
export class AddWalletTransactionsIdempotencyIndex1700000047000 implements MigrationInterface {
  name = 'AddWalletTransactionsIdempotencyIndex1700000047000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_wallet_tx_settlement_idempotency"
      ON "wallet_transactions" ("wallet_id", "reference_id", "type")
      WHERE "reference_id" IS NOT NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "idx_wallet_tx_settlement_idempotency";`);
  }
}
