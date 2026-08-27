import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Inteligência Urbana — abas "Zonas Urbanas"/"Áreas Operacionais"
// reusam a MESMA tabela `geofences` (não duplicam o sistema de desenho de
// polígono/círculo), categorizadas por `categoria_urbana`. NULL = cerca de
// despacho tradicional, comportamento 100% inalterado.
export class AddCategoriaUrbanaToGeofences1700000106000 implements MigrationInterface {
  name = 'AddCategoriaUrbanaToGeofences1700000106000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "geofence_categoria_urbana_enum" AS ENUM ('ZONA_URBANA', 'AREA_OPERACIONAL');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE "geofence_tipo_area_operacional_enum" AS ENUM ('PREMIUM', 'RESTRITA', 'EMBARQUE', 'ALTA_DEMANDA', 'CORPORATIVA');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await qr.query(`
      ALTER TABLE "geofences"
        ADD COLUMN IF NOT EXISTS "categoria_urbana" "geofence_categoria_urbana_enum" NULL,
        ADD COLUMN IF NOT EXISTS "tipo_area_operacional" "geofence_tipo_area_operacional_enum" NULL,
        ADD COLUMN IF NOT EXISTS "multiplicador_tarifa" NUMERIC(5,2) NULL,
        ADD COLUMN IF NOT EXISTS "prioridade_distribuicao" INTEGER NULL;
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS IDX_geofences_categoria_urbana ON geofences (categoria_urbana);`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS IDX_geofences_categoria_urbana;`);
    await qr.query(`
      ALTER TABLE "geofences"
        DROP COLUMN IF EXISTS "categoria_urbana",
        DROP COLUMN IF EXISTS "tipo_area_operacional",
        DROP COLUMN IF EXISTS "multiplicador_tarifa",
        DROP COLUMN IF EXISTS "prioridade_distribuicao";
    `);
    await qr.query(`DROP TYPE IF EXISTS "geofence_categoria_urbana_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "geofence_tipo_area_operacional_enum";`);
  }
}
