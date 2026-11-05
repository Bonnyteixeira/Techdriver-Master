import { MigrationInterface, QueryRunner } from 'typeorm';

// MEN-06 — o meio de pagamento da mensalidade (BOLETO/PIX/CREDITO/DEBITO)
// separado do número de parcelas. `payment_method` (A_VISTA/DEBITO/CREDITO/
// PARCELADO) misturava as duas coisas: um PARCELADO não dizia se era boleto ou
// cartão. A coluna antiga continua (compatibilidade da tela de Assinaturas) e
// passa a ser derivada de `meio` + `installments`.
// Conversão dos registros existentes: CREDITO/DEBITO viram o meio de mesmo
// nome; A_VISTA/PARCELADO não registravam o meio → NULL (legado, "meio não
// informado"), nunca um meio inventado.
export class AssinaturaMeioPagamento1700000204000 implements MigrationInterface {
  name = 'AssinaturaMeioPagamento1700000204000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "driver_subscriptions" ADD COLUMN IF NOT EXISTS "meio" varchar(10) NULL`);
    await qr.query(`
      ALTER TABLE "driver_subscriptions" ADD CONSTRAINT "CHK_driver_subscriptions_meio"
        CHECK ("meio" IS NULL OR "meio" IN ('BOLETO', 'PIX', 'CREDITO', 'DEBITO'))
    `);
    await qr.query(`
      UPDATE "driver_subscriptions" SET "meio" = "payment_method"::text
       WHERE "payment_method"::text IN ('CREDITO', 'DEBITO')
    `);
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "driver_subscriptions" DROP CONSTRAINT IF EXISTS "CHK_driver_subscriptions_meio"`);
    await qr.query(`ALTER TABLE "driver_subscriptions" DROP COLUMN IF EXISTS "meio"`);
  }
}
