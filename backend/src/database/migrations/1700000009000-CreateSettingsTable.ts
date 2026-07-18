import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSettingsTable1700000009000 implements MigrationInterface {
  name = 'CreateSettingsTable1700000009000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id          uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   uuid NOT NULL,
        key         varchar NOT NULL,
        value       text,
        created_at  timestamp NOT NULL DEFAULT now(),
        updated_at  timestamp NOT NULL DEFAULT now()
      );

      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_settings_tenant_key" ON settings(tenant_id, key);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS settings CASCADE`);
  }
}
