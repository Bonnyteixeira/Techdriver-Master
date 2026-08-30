import { MigrationInterface, QueryRunner } from 'typeorm';

// Correção do módulo Categorias (auditoria operacional):
//
//  CAT-02 — soft delete: `service_categories` ganha `deleted_at`. A partir
//           daqui NENHUMA exclusão é física (o `@DeleteDateColumn` da entidade
//           filtra automaticamente as linhas removidas).
//
//  CAT-10 — integridade: `tenant_id` passa a ser NOT NULL + FK pra `tenants`,
//           e ganha índice único parcial `(tenant_id, lower(name))` entre as
//           categorias vivas (não bloqueia recriar um nome já soft-deleted).
//
// Guardas defensivas: se existir alguma categoria com `tenant_id NULL` ou
// algum nome duplicado no mesmo tenant, a migration ABORTA com mensagem clara
// em vez de falhar no meio — esses casos precisam de decisão manual.
export class HardenServiceCategories1700000113000 implements MigrationInterface {
  name = 'HardenServiceCategories1700000113000';

  async up(qr: QueryRunner): Promise<void> {
    // ── CAT-02: soft delete ────────────────────────────────────────────────
    await qr.query(`ALTER TABLE service_categories ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_service_categories_deleted_at ON service_categories(deleted_at)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_service_categories_tenant_active ON service_categories(tenant_id, active) WHERE deleted_at IS NULL`);

    // ── CAT-10: tenant_id NOT NULL + FK ───────────────────────────────────
    const orfas: Array<{ n: string }> = await qr.query(
      `SELECT COUNT(*)::text AS n FROM service_categories WHERE tenant_id IS NULL`,
    );
    if (Number(orfas[0]?.n ?? 0) > 0) {
      throw new Error(
        `HardenServiceCategories: existem ${orfas[0].n} categoria(s) com tenant_id NULL. ` +
          `Atribua um tenant ou remova essas linhas antes de rodar esta migration.`,
      );
    }

    const dupes: Array<{ n: string }> = await qr.query(
      `SELECT COUNT(*)::text AS n FROM (
         SELECT tenant_id, lower(name) FROM service_categories
         WHERE deleted_at IS NULL
         GROUP BY tenant_id, lower(name) HAVING COUNT(*) > 1
       ) d`,
    );
    if (Number(dupes[0]?.n ?? 0) > 0) {
      throw new Error(
        `HardenServiceCategories: existem nomes de categoria duplicados no mesmo tenant. ` +
          `Renomeie ou desative as duplicatas antes de rodar esta migration.`,
      );
    }

    await qr.query(`ALTER TABLE service_categories ALTER COLUMN tenant_id SET NOT NULL`);
    await qr.query(`
      DO $$ BEGIN
        ALTER TABLE service_categories
          ADD CONSTRAINT fk_service_categories_tenant
          FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    // ── CAT-10: unicidade de nome entre categorias vivas ──────────────────
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_service_categories_tenant_name_alive
        ON service_categories (tenant_id, lower(name))
        WHERE deleted_at IS NULL
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_service_categories_tenant_name_alive`);
    await qr.query(`ALTER TABLE service_categories DROP CONSTRAINT IF EXISTS fk_service_categories_tenant`);
    await qr.query(`ALTER TABLE service_categories ALTER COLUMN tenant_id DROP NOT NULL`);
    await qr.query(`DROP INDEX IF EXISTS idx_service_categories_tenant_active`);
    await qr.query(`DROP INDEX IF EXISTS idx_service_categories_deleted_at`);
    await qr.query(`ALTER TABLE service_categories DROP COLUMN IF EXISTS deleted_at`);
  }
}
