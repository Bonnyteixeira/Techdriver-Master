import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Fase 4) — achado real reproduzido ao vivo:
// ContractsService.findAll() filtra por tenant_id e ordena por created_at,
// mas só existiam índices simples em tenant_id e status — nenhum cobre o
// ORDER BY. A 1M de linhas (1 tenant), mesmo já limitada a 1000 linhas pelo
// teto de segurança adicionado em ContractsService.findAll(), a query ainda
// levava 12,6s ordenando o conjunto inteiro antes de aplicar o LIMIT.
// Índice composto (tenant_id, created_at DESC) serve filtro + ordenação
// juntos, sem precisar ordenar o resultado inteiro.
export class AddContractsTenantCreatedAtIndex1700000169000 implements MigrationInterface {
  name = 'AddContractsTenantCreatedAtIndex1700000169000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_contracts_tenant_created_at ON contracts (tenant_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_contracts_tenant_created_at`);
  }
}
