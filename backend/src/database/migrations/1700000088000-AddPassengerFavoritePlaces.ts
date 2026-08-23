import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela de Solicitar Corrida — Casa/Trabalho/Favoritos, precisa vir do
// backend (antes era 100% mock em FavoritesScreen.tsx, useState local).
export class AddPassengerFavoritePlaces1700000088000 implements MigrationInterface {
  name = 'AddPassengerFavoritePlaces1700000088000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE passenger_favorite_places (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        passenger_id UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        tipo VARCHAR NOT NULL,
        label VARCHAR NOT NULL,
        address VARCHAR NOT NULL,
        lat DECIMAL(10,7) NOT NULL,
        lng DECIMAL(10,7) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_passenger_favorite_places_passenger_id ON passenger_favorite_places(passenger_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS passenger_favorite_places;`);
  }
}
