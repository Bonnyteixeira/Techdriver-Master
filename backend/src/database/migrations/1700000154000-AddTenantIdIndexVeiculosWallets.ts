import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate 7 (Production Readiness) — Parte 7: dois achados médios/baixos da
// auditoria enterprise (2026-09-11). Mesmo padrão de índice já usado em
// corridas/motoristas/passageiros/payments (tenant_id isolado), que essas
// duas tabelas nunca receberam. EXPLAIN ANALYZE rodado antes/depois (ver
// relatório do gate): no volume atual de dados (13 veículos, 33 wallets) o
// planner segue preferindo Seq Scan — comportamento correto do Postgres
// para tabela pequena, não uma falha do índice. O ganho é preventivo: mesmo
// padrão de escala que já protege corridas/motoristas.
export class AddTenantIdIndexVeiculosWallets1700000154000 implements MigrationInterface {
  name = 'AddTenantIdIndexVeiculosWallets1700000154000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_veiculos_tenant_id" ON "veiculos" ("tenant_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_wallets_tenant_id" ON "wallets" ("tenant_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_wallets_tenant_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_veiculos_tenant_id"`);
  }
}
