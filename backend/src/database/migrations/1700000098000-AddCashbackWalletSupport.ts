import { MigrationInterface, QueryRunner } from 'typeorm';

// Motor real de Cashback por passageiro (Carteira do Passageiro) — até aqui
// `marketing_cashbacks` era só uma campanha com contadores agregados que o
// admin editava manualmente (valor_gerado/valor_utilizado), sem nenhuma
// coluna ou código que credite a carteira de um passageiro específico.
// `vezes_utilizado` é o cap global da campanha (quantidade_maxima), contado
// aqui porque não existe hoje. O novo valor no enum de wallet_transactions
// segue o mesmo padrão de FixWalletTransactionsTypeEnumDrift1700000046000
// (ALTER TYPE ADD VALUE, aditivo).
export class AddCashbackWalletSupport1700000098000 implements MigrationInterface {
  name = 'AddCashbackWalletSupport1700000098000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE wallet_transactions_type_enum ADD VALUE IF NOT EXISTS 'CASHBACK';`);
    await qr.query(`ALTER TABLE marketing_cashbacks ADD COLUMN vezes_utilizado INT NOT NULL DEFAULT 0;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE marketing_cashbacks DROP COLUMN IF EXISTS vezes_utilizado;`);
    // Postgres não suporta DROP VALUE de enum — sem down real pro CASHBACK
    // (mesma limitação já documentada em 1700000046000).
  }
}
