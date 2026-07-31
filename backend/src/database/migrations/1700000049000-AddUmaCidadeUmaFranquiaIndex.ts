import { MigrationInterface, QueryRunner } from 'typeorm';

// RN (doc/BUSINESS_RULES.md §4 — "uma cidade = uma franquia"). Índice único
// parcial: só entre tenants tenant_type=FRANQUIA, não deletados, com
// city/state preenchidos — é o backup de banco contra a corrida de
// concorrência que a checagem em TenantsService.assertCidadeUnica() sozinha
// não fecha (dois cadastros simultâneos para a mesma cidade). Comparação
// case-insensitive via lower() para não deixar "São Paulo" e "são paulo"
// colidirem como cidades diferentes.
export class AddUmaCidadeUmaFranquiaIndex1700000049000 implements MigrationInterface {
  name = 'AddUmaCidadeUmaFranquiaIndex1700000049000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_tenants_uma_cidade_uma_franquia"
      ON "tenants" (LOWER("city"), LOWER("state"))
      WHERE "tenant_type" = 'FRANQUIA' AND "deleted_at" IS NULL AND "city" IS NOT NULL AND "state" IS NOT NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "idx_tenants_uma_cidade_uma_franquia";`);
  }
}
