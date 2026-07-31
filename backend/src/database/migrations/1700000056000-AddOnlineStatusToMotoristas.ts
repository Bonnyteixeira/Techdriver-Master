import { MigrationInterface, QueryRunner } from 'typeorm';

// P7 (hardening — certificação nacional): achado real na homologação E2E —
// POST /motoristas/:id/status sempre retornava 500 (gravava em uma coluna
// que não existia nem na entity nem no banco, escondido atrás de `as any`).
// Endpoint e DTO existiam desde sempre, mas nunca funcionaram de verdade.
export class AddOnlineStatusToMotoristas1700000056000 implements MigrationInterface {
  name = 'AddOnlineStatusToMotoristas1700000056000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "motoristas_online_status_enum" AS ENUM ('ONLINE', 'OFFLINE', 'BUSY');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "online_status" "motoristas_online_status_enum" NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "online_status"`);
    await qr.query(`DROP TYPE IF EXISTS "motoristas_online_status_enum"`);
  }
}
