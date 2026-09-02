import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 7 (CTB-003) — ciclo de vida do vínculo franquia ↔ escritório contábil.
//  Adiciona SUSPENSO e REVOGADO ao enum de status do escritório para que
//  "remover" um escritório com histórico seja revogação (soft), não DELETE.
//  `ADD VALUE IF NOT EXISTS` é aditivo e seguro (mesmo padrão de
//  1700000046000 / 1700000098000).
// ─────────────────────────────────────────────────────────────────────────────
export class Gate7AccountingHardening1700000125000 implements MigrationInterface {
  name = 'Gate7AccountingHardening1700000125000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE accounting_firms_status_enum ADD VALUE IF NOT EXISTS 'SUSPENSO'`);
    await qr.query(`ALTER TYPE accounting_firms_status_enum ADD VALUE IF NOT EXISTS 'REVOGADO'`);
    // índice p/ a checagem de histórico em removeFirm (count por tenant)
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_accounting_documents_tenant ON accounting_documents (tenant_id)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_accounting_users_escritorio ON accounting_users (escritorio_id)`);
  }

  async down(qr: QueryRunner): Promise<void> {
    // enum ADD VALUE não é revertível in-place; os índices sim.
    await qr.query(`DROP INDEX IF EXISTS idx_accounting_documents_tenant`);
    await qr.query(`DROP INDEX IF EXISTS idx_accounting_users_escritorio`);
  }
}
