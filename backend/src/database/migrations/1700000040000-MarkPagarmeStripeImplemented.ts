import { MigrationInterface, QueryRunner } from 'typeorm';

// PagarmeAdapter/StripeAdapter passam a existir (cobrança real via Orders API
// v5 / PaymentIntents) — atualiza o catálogo seedado em
// CreatePaymentProvidersTables pra refletir isso; o frontend (tela de
// Gateways) já lê `implementado` direto do catálogo, sem lista hardcoded.
export class MarkPagarmeStripeImplemented1700000040000 implements MigrationInterface {
  name = 'MarkPagarmeStripeImplemented1700000040000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`UPDATE payment_providers SET implementado = true WHERE code IN ('PAGARME', 'STRIPE');`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`UPDATE payment_providers SET implementado = false WHERE code IN ('PAGARME', 'STRIPE');`);
  }
}
