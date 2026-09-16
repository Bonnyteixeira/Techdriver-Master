import { MigrationInterface, QueryRunner } from 'typeorm';

// Missão Enterprise Gold Final (achado J — seletor de serviço não escala).
// Dois índices reais, um para cada metade da query de CustomServicesService
// .search(): `idx_custom_services_tenant_ordem` cobre o WHERE tenant_id=/
// ORDER BY ordem (mesmo padrão de 1700000154000-AddTenantIdIndexVeiculosWallets);
// `idx_custom_services_nome_trgm` (GIN + pg_trgm) cobre o filtro `nome ILIKE
// %q%` — sem trigram, ILIKE com wildcard nas duas pontas nunca usa um btree
// comum e vira Seq Scan sempre, inclusive a 100k linhas.
export class AddCustomServicesSearchIndexes1700000161000 implements MigrationInterface {
  name = 'AddCustomServicesSearchIndexes1700000161000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pg_trgm"`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_custom_services_tenant_ordem" ON "custom_services" ("tenant_id", "ordem")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_custom_services_nome_trgm" ON "custom_services" USING gin ("nome" gin_trgm_ops)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_custom_services_nome_trgm"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_custom_services_tenant_ordem"`);
    // Extensão pg_trgm não é removida — pode ser reusada por outros índices/
    // buscas futuros; DROP EXTENSION quebraria qualquer outro uso já criado.
  }
}
