import { MigrationInterface, QueryRunner } from 'typeorm';

// P0-07 / CAP-14 — validade do Pix (minutos) configurada pelo operador no
// painel, por gateway (Plataforma & Integrações → gateways). NULL = padrão do
// servidor (15 min). Nunca vem do app.
export class GatewayPixExpiracao1700000201000 implements MigrationInterface {
  name = 'GatewayPixExpiracao1700000201000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "tenant_payment_providers" ADD COLUMN IF NOT EXISTS "pix_expiracao_minutos" integer NULL`);
    await qr.query(`
      ALTER TABLE "tenant_payment_providers"
        ADD CONSTRAINT "CHK_tpp_pix_expiracao_minutos" CHECK ("pix_expiracao_minutos" IS NULL OR "pix_expiracao_minutos" BETWEEN 5 AND 1440)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "tenant_payment_providers" DROP CONSTRAINT IF EXISTS "CHK_tpp_pix_expiracao_minutos"`);
    await qr.query(`ALTER TABLE "tenant_payment_providers" DROP COLUMN IF EXISTS "pix_expiracao_minutos"`);
  }
}
