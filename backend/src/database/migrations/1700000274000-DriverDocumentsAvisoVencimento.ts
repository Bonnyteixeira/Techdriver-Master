import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-071 — vencimento de documentos do motorista: guarda o menor marco de
//  aviso já enviado (30, 7, 1 ou 0 = vencido) para o job diário não repetir o
//  mesmo push. Índice parcial só sobre documentos aprovados com validade.
// ─────────────────────────────────────────────────────────────────────────────
export class DriverDocumentsAvisoVencimento1700000274000 implements MigrationInterface {
  name = 'DriverDocumentsAvisoVencimento1700000274000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "driver_documents" ADD COLUMN IF NOT EXISTS "aviso_vencimento_dias" smallint NULL`);
    await qr.query(`ALTER TABLE "driver_documents" ADD CONSTRAINT "CHK_driver_documents_aviso_vencimento" CHECK ("aviso_vencimento_dias" IS NULL OR "aviso_vencimento_dias" IN (30, 7, 1, 0))`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_driver_documents_validade_aprovado" ON "driver_documents" ("validade") WHERE "status" = 'APROVADO' AND "validade" IS NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_driver_documents_validade_aprovado"`);
    await qr.query(`ALTER TABLE "driver_documents" DROP CONSTRAINT IF EXISTS "CHK_driver_documents_aviso_vencimento"`);
    await qr.query(`ALTER TABLE "driver_documents" DROP COLUMN IF EXISTS "aviso_vencimento_dias"`);
  }
}
