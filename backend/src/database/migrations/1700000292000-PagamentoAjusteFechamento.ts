import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-11 / RN-048 (Etapa 6) — ajuste estimativa → valor final no gateway.
//  `reconcileForFinalizedRide` sobrescrevia `payments.amount` com o valor
//  final sem mexer no gateway (o passageiro pagava a estimativa). Agora o
//  ajuste é uma operação rastreável: COMPLEMENTO (cobrança da diferença no
//  mesmo cartão) ou ESTORNO_PARCIAL (devolução do excedente), com status e
//  retry pelo worker de pendências. Só colunas aditivas.
// ─────────────────────────────────────────────────────────────────────────────
export class PagamentoAjusteFechamento1700000292000 implements MigrationInterface {
  name = 'PagamentoAjusteFechamento1700000292000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "ajuste_tipo" VARCHAR(20) NULL`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "ajuste_valor" DECIMAL(10,2) NULL`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "ajuste_status" VARCHAR(20) NULL`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "ajuste_external_id" VARCHAR(120) NULL`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "ajuste_tentativas" INT NOT NULL DEFAULT 0`);
    await qr.query(`ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "ajuste_proxima_tentativa_em" TIMESTAMP NULL`);
    await qr.query(`ALTER TABLE "payments" ADD CONSTRAINT "CHK_payments_ajuste_tipo" CHECK ("ajuste_tipo" IS NULL OR "ajuste_tipo" IN ('COMPLEMENTO', 'ESTORNO_PARCIAL'))`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_payments_ajuste_pendente" ON "payments" ("ajuste_proxima_tentativa_em") WHERE "ajuste_status" = 'PENDENTE'`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_payments_ajuste_pendente"`);
    await qr.query(`ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "CHK_payments_ajuste_tipo"`);
    for (const c of ['ajuste_proxima_tentativa_em', 'ajuste_tentativas', 'ajuste_external_id', 'ajuste_status', 'ajuste_valor', 'ajuste_tipo']) {
      await qr.query(`ALTER TABLE "payments" DROP COLUMN IF EXISTS "${c}"`);
    }
  }
}
