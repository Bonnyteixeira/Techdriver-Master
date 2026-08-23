import { MigrationInterface, QueryRunner } from 'typeorm';

// Fluxo Confirmação + Pagamento (antes de buscar motorista): guarda o valor
// que ficou bloqueado na Carteira do passageiro na confirmação (Wallet.balanceBlocked),
// pra liberar (cancelamento) ou capturar (finalizar()) exatamente esse valor.
export class AddCorridaPaymentFlowFields1700000092000 implements MigrationInterface {
  name = 'AddCorridaPaymentFlowFields1700000092000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas ADD COLUMN carteira_reserva_valor DECIMAL(10,2) NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE corridas DROP COLUMN IF EXISTS carteira_reserva_valor;`);
  }
}
