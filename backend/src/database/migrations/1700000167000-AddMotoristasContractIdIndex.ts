import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real
// CRÍTICO, descoberto ao vivo: `motoristas.contract_id` tem uma FOREIGN KEY
// (FK_motoristas_contract_id, ON DELETE SET NULL) pra contracts(id), mas
// NENHUM índice na coluna — Postgres não indexa FK automaticamente. Toda
// exclusão de contrato (ContractsService.remove(), rota real e já em uso)
// obriga o Postgres a varrer a tabela `motoristas` INTEIRA pra achar linhas
// que referenciam o contrato antes de aplicar o SET NULL. Reproduzido ao vivo
// nesta auditoria: um lote de exclusão em massa (dataset de teste) travou em
// timeout repetidas vezes só por causa desta varredura, mesmo com poucas
// linhas de fato relacionadas. Numa base de produção com muitos motoristas,
// isso significa que excluir UM contrato qualquer trava a transação.
export class AddMotoristasContractIdIndex1700000167000 implements MigrationInterface {
  name = 'AddMotoristasContractIdIndex1700000167000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_motoristas_contract_id ON motoristas (contract_id) WHERE contract_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_motoristas_contract_id`);
  }
}
