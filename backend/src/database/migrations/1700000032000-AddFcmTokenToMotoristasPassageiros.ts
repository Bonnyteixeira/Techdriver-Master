import { MigrationInterface, QueryRunner } from 'typeorm';

// A migration 1700000014000 removeu `fcm_token` de `motoristas`/`passageiros` por
// estar confirmado sem nenhum uso no código na época (reconciliação de schema
// legado). Agora que Central de Notificações (backend/src/notification-campaigns)
// precisa de um token real por motorista/passageiro para o pipeline de disparo
// via FcmService, a coluna volta — mapeada nas entities e usada de verdade, não
// mais um campo legado morto.
export class AddFcmTokenToMotoristasPassageiros1700000032000 implements MigrationInterface {
  name = 'AddFcmTokenToMotoristasPassageiros1700000032000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas ADD COLUMN IF NOT EXISTS fcm_token VARCHAR;
      ALTER TABLE passageiros ADD COLUMN IF NOT EXISTS fcm_token VARCHAR;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas DROP COLUMN IF EXISTS fcm_token;
      ALTER TABLE passageiros DROP COLUMN IF EXISTS fcm_token;
    `);
  }
}
