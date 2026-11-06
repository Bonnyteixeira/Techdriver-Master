import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-064 (Etapa 6) — corrida em dinheiro: confirmação de recebimento, troco,
//  "passageiro não pagou", limite de dívida do motorista e bloqueio.
//   • corridas.dinheiro_* — estado da cobrança em espécie (PENDENTE →
//     RECEBIDO | NAO_PAGO → REGULARIZADO), valor recebido e troco do servidor;
//   • motoristas.bloqueio_divida_limite — limite ultrapassado (motorista fora
//     de operação até a dívida voltar para dentro do limite).
//  Só colunas aditivas + índice parcial para a trava de nova solicitação.
// ─────────────────────────────────────────────────────────────────────────────
export class CorridaDinheiroRecebimento1700000293000 implements MigrationInterface {
  name = 'CorridaDinheiroRecebimento1700000293000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "dinheiro_status" VARCHAR(20) NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "dinheiro_valor_recebido" DECIMAL(10,2) NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "dinheiro_troco" DECIMAL(10,2) NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "dinheiro_confirmado_at" TIMESTAMPTZ NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD CONSTRAINT "CHK_corridas_dinheiro_status"
      CHECK ("dinheiro_status" IS NULL OR "dinheiro_status" IN ('PENDENTE', 'RECEBIDO', 'NAO_PAGO', 'REGULARIZADO'))`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_corridas_dinheiro_nao_pago" ON "corridas" ("passageiro_id") WHERE "dinheiro_status" = 'NAO_PAGO'`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "bloqueio_divida_limite" DECIMAL(10,2) NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "bloqueio_divida_limite"`);
    await qr.query(`DROP INDEX IF EXISTS "IDX_corridas_dinheiro_nao_pago"`);
    await qr.query(`ALTER TABLE "corridas" DROP CONSTRAINT IF EXISTS "CHK_corridas_dinheiro_status"`);
    for (const c of ['dinheiro_confirmado_at', 'dinheiro_troco', 'dinheiro_valor_recebido', 'dinheiro_status']) {
      await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "${c}"`);
    }
  }
}
