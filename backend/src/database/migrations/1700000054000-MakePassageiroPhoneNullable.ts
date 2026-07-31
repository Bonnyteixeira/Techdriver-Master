import { MigrationInterface, QueryRunner } from 'typeorm';

// P7 (hardening — certificação nacional): achado via homologação E2E real —
// a entity Passageiro já declarava `phone` como `nullable: true` (e o DTO
// como @IsOptional), mas a coluna no Postgres continuava NOT NULL desde a
// migration original. Mesma classe de drift schema↔entity documentada em
// 1700000046000-FixWalletTransactionsTypeEnumDrift. Sem isso, todo cadastro
// de passageiro sem telefone quebra com 500 genérico.
export class MakePassageiroPhoneNullable1700000054000 implements MigrationInterface {
  name = 'MakePassageiroPhoneNullable1700000054000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passageiros" ALTER COLUMN "phone" DROP NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`UPDATE "passageiros" SET "phone" = '' WHERE "phone" IS NULL`);
    await qr.query(`ALTER TABLE "passageiros" ALTER COLUMN "phone" SET NOT NULL`);
  }
}
