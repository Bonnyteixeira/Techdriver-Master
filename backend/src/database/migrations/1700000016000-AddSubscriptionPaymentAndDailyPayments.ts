import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha os dois últimos pontos do módulo Financeiro que ainda dependiam de dado
// determinístico no frontend (financeiro-mock.service.ts):
//  - driver_subscriptions não guardava como o motorista pagou a mensalidade
//    (forma/parcelas) — tela "Assinaturas" inventava isso a partir do id.
//  - Não existia nenhuma tabela para registrar pagamentos de diária
//    individualmente (só o modelo de cobrança DAILY_FEE em driver_billing_plans)
//    — tela "Diárias" gerava um histórico fake determinístico por motorista.
export class AddSubscriptionPaymentAndDailyPayments1700000016000 implements MigrationInterface {
  name = 'AddSubscriptionPaymentAndDailyPayments1700000016000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE driver_subscriptions_payment_method_enum AS ENUM ('A_VISTA', 'DEBITO', 'CREDITO', 'PARCELADO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      ALTER TABLE driver_subscriptions
        ADD COLUMN IF NOT EXISTS payment_method driver_subscriptions_payment_method_enum NOT NULL DEFAULT 'A_VISTA',
        ADD COLUMN IF NOT EXISTS installments   SMALLINT NOT NULL DEFAULT 1;

      DO $$ BEGIN
        CREATE TYPE driver_daily_payments_status_enum AS ENUM ('PAGA', 'PENDENTE');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      CREATE TABLE IF NOT EXISTS driver_daily_payments (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        driver_id      UUID NOT NULL,
        reference_date DATE NOT NULL,
        value          DECIMAL(10,2) NOT NULL,
        status         driver_daily_payments_status_enum NOT NULL DEFAULT 'PENDENTE',
        paid_at        TIMESTAMP,
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        updated_at     TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_driver_daily_payments_driver_date UNIQUE (driver_id, reference_date)
      );
      CREATE INDEX IF NOT EXISTS IDX_driver_daily_payments_tenant_id ON driver_daily_payments (tenant_id);
      CREATE INDEX IF NOT EXISTS IDX_driver_daily_payments_driver_id ON driver_daily_payments (driver_id);
      CREATE INDEX IF NOT EXISTS IDX_driver_daily_payments_status ON driver_daily_payments (status);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS driver_daily_payments;
      DROP TYPE IF EXISTS driver_daily_payments_status_enum;

      ALTER TABLE driver_subscriptions
        DROP COLUMN IF EXISTS payment_method,
        DROP COLUMN IF EXISTS installments;
      DROP TYPE IF EXISTS driver_subscriptions_payment_method_enum;
    `);
  }
}
