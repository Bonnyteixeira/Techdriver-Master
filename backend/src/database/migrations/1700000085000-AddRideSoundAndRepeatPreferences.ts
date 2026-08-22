import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Som de Notificação — segunda leva (BR-SOUND-003/010): som
// dedicado de "Nova Corrida" (independente do som geral) e repetição do
// alerta com timeout de segurança. Junto, a leva de sons foi trocada (10 ids
// novos, mais fortes — ver mobile/scripts/generate-notification-sounds.js),
// então esta migration também remapeia qualquer `notification_sound_id`
// gravado com um id antigo pro default novo, em vez de deixar uma linha
// órfã apontando pra um asset que não existe mais.
export class AddRideSoundAndRepeatPreferences1700000085000 implements MigrationInterface {
  name = 'AddRideSoundAndRepeatPreferences1700000085000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users ADD COLUMN new_ride_sound_id VARCHAR NOT NULL DEFAULT 'priority_ring';
      ALTER TABLE users ADD COLUMN notification_repeat_mode VARCHAR NOT NULL DEFAULT 'twice';

      UPDATE users SET notification_sound_id = 'classic_ring'
      WHERE notification_sound_id NOT IN (
        'classic_ring', 'digital_ring', 'modern_bell', 'crystal', 'pulse_ring',
        'dynamic_tone', 'premium_bell', 'smart_alert', 'classic_digital', 'priority_ring'
      );

      ALTER TABLE users ALTER COLUMN notification_sound_id SET DEFAULT 'classic_ring';
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users DROP COLUMN IF EXISTS new_ride_sound_id;
      ALTER TABLE users DROP COLUMN IF EXISTS notification_repeat_mode;
      ALTER TABLE users ALTER COLUMN notification_sound_id SET DEFAULT 'sino-suave';
    `);
  }
}
