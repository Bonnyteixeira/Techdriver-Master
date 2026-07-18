import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterServiceCategoriesAddFields1700000008000 implements MigrationInterface {
  name = 'AlterServiceCategoriesAddFields1700000008000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE "service_vehicle_type_enum" AS ENUM ('CARRO', 'MOTO', 'SUV', 'VAN', 'TAXI', 'UTILITARIO', 'OUTRO');

      ALTER TABLE service_categories
        ADD COLUMN IF NOT EXISTS vehicle_type              "service_vehicle_type_enum" NOT NULL DEFAULT 'CARRO',
        ADD COLUMN IF NOT EXISTS included_distance_km       NUMERIC(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS included_time_minutes      INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS image_url                  TEXT,
        ADD COLUMN IF NOT EXISTS main_image_url              TEXT,
        ADD COLUMN IF NOT EXISTS gallery_images              JSONB,
        ADD COLUMN IF NOT EXISTS primary_color               VARCHAR(9),
        ADD COLUMN IF NOT EXISTS secondary_color             VARCHAR(9),
        ADD COLUMN IF NOT EXISTS tolerance_minutes           INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS wait_fee_per_minute         NUMERIC(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS max_wait_minutes            INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS cancellation_fee            NUMERIC(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS free_cancellation_minutes   INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS allows_intercity            BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS allows_interstate           BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS requires_manual_approval    BOOLEAN NOT NULL DEFAULT false;

      CREATE INDEX IF NOT EXISTS idx_service_categories_vehicle_type ON service_categories(vehicle_type);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE service_categories
        DROP COLUMN IF EXISTS vehicle_type,
        DROP COLUMN IF EXISTS included_distance_km,
        DROP COLUMN IF EXISTS included_time_minutes,
        DROP COLUMN IF EXISTS image_url,
        DROP COLUMN IF EXISTS main_image_url,
        DROP COLUMN IF EXISTS gallery_images,
        DROP COLUMN IF EXISTS primary_color,
        DROP COLUMN IF EXISTS secondary_color,
        DROP COLUMN IF EXISTS tolerance_minutes,
        DROP COLUMN IF EXISTS wait_fee_per_minute,
        DROP COLUMN IF EXISTS max_wait_minutes,
        DROP COLUMN IF EXISTS cancellation_fee,
        DROP COLUMN IF EXISTS free_cancellation_minutes,
        DROP COLUMN IF EXISTS allows_intercity,
        DROP COLUMN IF EXISTS allows_interstate,
        DROP COLUMN IF EXISTS requires_manual_approval;

      DROP TYPE IF EXISTS "service_vehicle_type_enum";
    `);
  }
}
