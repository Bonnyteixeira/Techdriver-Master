import { MigrationInterface, QueryRunner } from 'typeorm';

// P7 (hardening — certificação nacional): achado via teste de isolamento
// multi-tenant contra a API viva — mesma classe de drift schema↔entity já
// corrigida para passageiros (migration 1700000054000): a entity Motorista
// já declarava `phone` como `nullable: true` (e o DTO como @IsOptional), mas
// a coluna no Postgres continuava NOT NULL desde a migration original. Todo
// cadastro de motorista sem telefone quebrava com 500 genérico.
export class MakeMotoristaPhoneNullable1700000057000 implements MigrationInterface {
  name = 'MakeMotoristaPhoneNullable1700000057000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" ALTER COLUMN "phone" DROP NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`UPDATE "motoristas" SET "phone" = '' WHERE "phone" IS NULL`);
    await qr.query(`ALTER TABLE "motoristas" ALTER COLUMN "phone" SET NOT NULL`);
  }
}
