import { MigrationInterface, QueryRunner } from 'typeorm';

// MEN-03 / MEN-08 / DIA-01 — `payments` deixa de ser só "pagamento de
// corrida": a mensalidade do motorista (boleto por parcela) e a diária (Pix)
// também são cobradas pelo Motor de Roteamento e registradas aqui, com as
// colunas boleto_* / pix_* já existentes.
//   referencia_tipo  CORRIDA | MENSALIDADE | DIARIA (varchar, sem enum)
//   referencia_id    id da parcela (driver_subscription_installments) ou da
//                    diária (driver_daily_payments); NULL para corrida (usa ride_id)
// ride_id e passenger_id viram opcionais (cobrança de motorista não tem
// corrida nem passageiro). UNIQUE(ride_id) continua valendo para corridas
// (NULLs não colidem); UNIQUE parcial (referencia_tipo, referencia_id) impede
// duas cobranças vivas para a mesma parcela/diária.
export class PagamentosReferencia1700000202000 implements MigrationInterface {
  name = 'PagamentosReferencia1700000202000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "payments" ALTER COLUMN "ride_id" DROP NOT NULL`);
    await qr.query(`ALTER TABLE "payments" ALTER COLUMN "passenger_id" DROP NOT NULL`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "referencia_tipo" varchar(20) NOT NULL DEFAULT 'CORRIDA'`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "referencia_id" uuid NULL`);
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_payments_referencia"
        ON "payments" ("referencia_tipo", "referencia_id") WHERE "referencia_id" IS NOT NULL
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_payments_driver_referencia" ON "payments" ("driver_id", "referencia_tipo")`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_payments_driver_referencia"`);
    await qr.query(`DROP INDEX IF EXISTS "UQ_payments_referencia"`);
    // Cobranças de motorista não cabem no modelo anterior (ride_id/passenger_id
    // obrigatórios): saem antes de restaurar o NOT NULL.
    await qr.query(`DELETE FROM "payments" WHERE "referencia_tipo" <> 'CORRIDA' OR "ride_id" IS NULL OR "passenger_id" IS NULL`);
    await qr.query(`ALTER TABLE "payments" DROP COLUMN IF EXISTS "referencia_id"`);
    await qr.query(`ALTER TABLE "payments" DROP COLUMN IF EXISTS "referencia_tipo"`);
    await qr.query(`ALTER TABLE "payments" ALTER COLUMN "passenger_id" SET NOT NULL`);
    await qr.query(`ALTER TABLE "payments" ALTER COLUMN "ride_id" SET NOT NULL`);
  }
}
