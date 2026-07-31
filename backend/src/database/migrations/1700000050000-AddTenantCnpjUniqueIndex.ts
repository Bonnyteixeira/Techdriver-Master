import { MigrationInterface, QueryRunner } from 'typeorm';

// P6 (hardening): sem esta constraint, reenviar o wizard de franquia depois de
// uma falha parcial (ver AddUmaCidadeUmaFranquiaIndex/1700000049000 e o
// endpoint transacional POST /master/franchises/onboarding) podia duplicar o
// tenant — só havia unicidade de slug (derivado do nome), nunca de CNPJ.
export class AddTenantCnpjUniqueIndex1700000050000 implements MigrationInterface {
  name = 'AddTenantCnpjUniqueIndex1700000050000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_tenants_cnpj_unico"
      ON "tenants" ("document")
      WHERE "document" IS NOT NULL AND "deleted_at" IS NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "idx_tenants_cnpj_unico";`);
  }
}
