import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Som de Notificação (app mobile, motorista) — preferências
// individuais de som/volume/vibração dos alertas (BR-SOUND-001/003/004).
// Mesma decisão de `preferred_theme`/`preferred_language`: sem tabela de
// catálogo própria porque os 10 sons não são administráveis pelo Painel
// Master, só ids fixos de assets já embarcados no app.
export class CreateUserNotificationPreferences1700000082000 implements MigrationInterface {
  name = 'CreateUserNotificationPreferences1700000082000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users ADD COLUMN notification_sound_id VARCHAR NOT NULL DEFAULT 'sino-suave';
      ALTER TABLE users ADD COLUMN notification_volume SMALLINT NOT NULL DEFAULT 100;
      ALTER TABLE users ADD COLUMN vibration_mode VARCHAR NOT NULL DEFAULT 'medium';
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users DROP COLUMN IF EXISTS notification_sound_id;
      ALTER TABLE users DROP COLUMN IF EXISTS notification_volume;
      ALTER TABLE users DROP COLUMN IF EXISTS vibration_mode;
    `);
  }
}
