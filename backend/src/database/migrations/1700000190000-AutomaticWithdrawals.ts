import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  Saque automático — o motorista pede, o sistema valida conta/saldo e envia a
//  transferência pelo gateway (Asaas /v3/transfers, Efí Pix-envio), sem
//  aprovação humana. Colunas de rastreabilidade/conciliação + travas:
//   • (driver_id, idempotency_key) único — clique repetido no "Sacar" nunca
//     gera um segundo saque.
//   • (gateway_provider_id, external_id) único — um id de transferência do
//     gateway corresponde a exatamente um saque (webhook repetido não cruza).
//   • pix_key passa a aceitar NULL (destino pode ser conta bancária).
//  Aditiva: nenhuma linha existente muda de significado (automatico=false).
// ─────────────────────────────────────────────────────────────────────────────
export class AutomaticWithdrawals1700000190000 implements MigrationInterface {
  name = 'AutomaticWithdrawals1700000190000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "withdrawal_requests" ALTER COLUMN "pix_key" DROP NOT NULL`);
    await qr.query(`
      ALTER TABLE "withdrawal_requests"
        ADD COLUMN IF NOT EXISTS "automatico" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "gateway_provider_id" uuid NULL,
        ADD COLUMN IF NOT EXISTS "external_id" varchar(100) NULL,
        ADD COLUMN IF NOT EXISTS "gateway_status" varchar(40) NULL,
        ADD COLUMN IF NOT EXISTS "motivo_falha" text NULL,
        ADD COLUMN IF NOT EXISTS "comprovante_url" text NULL,
        ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(80) NULL,
        ADD COLUMN IF NOT EXISTS "destino_tipo" varchar(10) NULL,
        ADD COLUMN IF NOT EXISTS "destino_mascarado" varchar(80) NULL,
        ADD COLUMN IF NOT EXISTS "falhou_em" timestamp NULL,
        ADD COLUMN IF NOT EXISTS "ultima_conciliacao_em" timestamp NULL,
        ADD COLUMN IF NOT EXISTS "tentativas_conciliacao" integer NOT NULL DEFAULT 0
    `);
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_withdrawal_requests_idempotency"
        ON "withdrawal_requests" ("driver_id", "idempotency_key") WHERE "idempotency_key" IS NOT NULL
    `);
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_withdrawal_requests_gateway_external"
        ON "withdrawal_requests" ("gateway_provider_id", "external_id") WHERE "external_id" IS NOT NULL
    `);
    // Conciliação periódica varre só saques automáticos em processamento.
    await qr.query(`
      CREATE INDEX IF NOT EXISTS "IDX_withdrawal_requests_conciliacao"
        ON "withdrawal_requests" ("status", "ultima_conciliacao_em") WHERE "automatico" = true
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_withdrawal_requests_conciliacao"`);
    await qr.query(`DROP INDEX IF EXISTS "UQ_withdrawal_requests_gateway_external"`);
    await qr.query(`DROP INDEX IF EXISTS "UQ_withdrawal_requests_idempotency"`);
    await qr.query(`
      ALTER TABLE "withdrawal_requests"
        DROP COLUMN IF EXISTS "tentativas_conciliacao", DROP COLUMN IF EXISTS "ultima_conciliacao_em",
        DROP COLUMN IF EXISTS "falhou_em", DROP COLUMN IF EXISTS "destino_mascarado", DROP COLUMN IF EXISTS "destino_tipo",
        DROP COLUMN IF EXISTS "idempotency_key", DROP COLUMN IF EXISTS "comprovante_url", DROP COLUMN IF EXISTS "motivo_falha",
        DROP COLUMN IF EXISTS "gateway_status", DROP COLUMN IF EXISTS "external_id", DROP COLUMN IF EXISTS "gateway_provider_id",
        DROP COLUMN IF EXISTS "automatico"
    `);
    // pix_key volta a NOT NULL só se não houver saque sem chave (conta bancária).
    await qr.query(`UPDATE "withdrawal_requests" SET "pix_key" = '' WHERE "pix_key" IS NULL`);
    await qr.query(`ALTER TABLE "withdrawal_requests" ALTER COLUMN "pix_key" SET NOT NULL`);
  }
}
