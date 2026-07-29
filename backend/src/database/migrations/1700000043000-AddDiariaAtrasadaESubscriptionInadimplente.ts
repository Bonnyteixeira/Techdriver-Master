import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Gestão Operacional: diárias atrasadas (referenceDate passada e ainda
// PENDENTE, calculado por BillingPlansService.atualizarDiariasAtrasadas) e
// assinaturas inadimplentes (expiresAt passado sem renovação, calculado por
// atualizarInadimplentes) precisam de um status próprio pra alimentar o
// dashboard operacional e disparar bloqueio automático — nenhum dos dois
// existia antes.
export class AddDiariaAtrasadaESubscriptionInadimplente1700000043000 implements MigrationInterface {
  name = 'AddDiariaAtrasadaESubscriptionInadimplente1700000043000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE driver_daily_payments_status_enum ADD VALUE IF NOT EXISTS 'ATRASADA';`);
    await qr.query(`ALTER TYPE driver_subscriptions_status_enum ADD VALUE IF NOT EXISTS 'INADIMPLENTE';`);
  }

  async down(qr: QueryRunner): Promise<void> {
    // Postgres não suporta DROP VALUE — recria o tipo (seguro só porque nenhuma
    // linha com o valor novo deve existir se o down for chamado logo após o up
    // em desenvolvimento; mesmo padrão já usado em 1700000017000).
    await qr.query(`
      UPDATE driver_daily_payments SET status = 'PENDENTE' WHERE status = 'ATRASADA';
      ALTER TABLE driver_daily_payments ALTER COLUMN status DROP DEFAULT;
      ALTER TABLE driver_daily_payments ALTER COLUMN status TYPE VARCHAR(20);
      DROP TYPE driver_daily_payments_status_enum;
      CREATE TYPE driver_daily_payments_status_enum AS ENUM ('PAGA', 'PENDENTE');
      ALTER TABLE driver_daily_payments ALTER COLUMN status TYPE driver_daily_payments_status_enum USING status::driver_daily_payments_status_enum;
      ALTER TABLE driver_daily_payments ALTER COLUMN status SET DEFAULT 'PENDENTE';

      UPDATE driver_subscriptions SET status = 'ATIVO' WHERE status = 'INADIMPLENTE';
      ALTER TABLE driver_subscriptions ALTER COLUMN status DROP DEFAULT;
      ALTER TABLE driver_subscriptions ALTER COLUMN status TYPE VARCHAR(20);
      DROP TYPE driver_subscriptions_status_enum;
      CREATE TYPE driver_subscriptions_status_enum AS ENUM ('ATIVO', 'INATIVO', 'EXPIRADO', 'CANCELADO');
      ALTER TABLE driver_subscriptions ALTER COLUMN status TYPE driver_subscriptions_status_enum USING status::driver_subscriptions_status_enum;
      ALTER TABLE driver_subscriptions ALTER COLUMN status SET DEFAULT 'ATIVO';
    `);
  }
}
