import { MigrationInterface, QueryRunner } from 'typeorm';

// `total_rides` existia em motoristas/passageiros desde a migration inicial mas
// nunca era incrementado por nenhum service — CorridasService.finalizar() agora
// incrementa e grava a data da última corrida (achado ao investigar por que a
// coluna sempre ficava zerada nas telas de Motoristas/Passageiros).
export class AddLastRideAtToMotoristasPassageiros1700000035000 implements MigrationInterface {
  name = 'AddLastRideAtToMotoristasPassageiros1700000035000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas ADD COLUMN last_ride_at TIMESTAMP;
      ALTER TABLE passageiros ADD COLUMN last_ride_at TIMESTAMP;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE passageiros DROP COLUMN IF EXISTS last_ride_at;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS last_ride_at;
    `);
  }
}
