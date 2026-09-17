import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Jurídico & Contratos, Fase 3 — teste de
// carga) — achado real reproduzido ao vivo: ao limpar os 5.000 usuários
// sintéticos criados para o teste de carga, `DELETE FROM users` travou em
// "canceling statement due to statement timeout" na mesma classe de bug já
// corrigida em `motoristas.contract_id` (migration 1700000167000):
// `motoristas.user_id` tem FK (FK_motoristas_user_id, ON DELETE SET NULL)
// pra users(id), sem NENHUM índice de suporte — Postgres varre `motoristas`
// inteira a cada exclusão de usuário. Em produção, excluir/desativar
// QUALQUER usuário (não só em massa) paga esse custo.
export class AddMotoristasUserIdIndex1700000168000 implements MigrationInterface {
  name = 'AddMotoristasUserIdIndex1700000168000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_motoristas_user_id ON motoristas (user_id) WHERE user_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_motoristas_user_id`);
  }
}
