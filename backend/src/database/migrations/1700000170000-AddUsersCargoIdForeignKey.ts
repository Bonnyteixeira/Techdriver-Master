import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Usuários Administrativos) — achado real
// reproduzido ao vivo: `users.cargo_id` nunca teve FK nenhuma pra
// `admin_cargos(id)`. Excluir um cargo em uso deixava usuários com cargoId
// apontando pra um registro inexistente — sem erro, sem aviso — mesmo o
// frontend já tendo uma mensagem pronta pra esse bloqueio, que nunca
// disparava de verdade (fechado também a nível de serviço em
// AdminCargosService.remove()). ON DELETE RESTRICT porque o produto quer
// BLOQUEAR a exclusão nesse caso, não desvincular silenciosamente (diferente
// do padrão SET NULL usado em contracts/motoristas). Índice de suporte —
// mesma classe de achado das migrations 1700000167000/1700000168000: FK sem
// índice força varredura completa da tabela referenciadora.
export class AddUsersCargoIdForeignKey1700000170000 implements MigrationInterface {
  name = 'AddUsersCargoIdForeignKey1700000170000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_users_cargo_id ON users (cargo_id) WHERE cargo_id IS NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE users
      ADD CONSTRAINT fk_users_cargo_id FOREIGN KEY (cargo_id) REFERENCES admin_cargos(id) ON DELETE RESTRICT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_cargo_id`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_users_cargo_id`);
  }
}
