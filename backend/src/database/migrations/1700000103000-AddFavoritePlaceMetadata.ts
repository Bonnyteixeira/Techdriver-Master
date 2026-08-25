import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela Favoritos (passageiro) — categoria (só relevante pra tipo=OUTRO;
// CASA/TRABALHO já são a própria categoria), observações livres, e
// contagem/data de uso (BR-FAV — "Última utilização"/"Utilizado N vezes"
// na lista, incrementados por PATCH .../usar sempre que o favorito é
// escolhido como destino de uma solicitação).
export class AddFavoritePlaceMetadata1700000103000 implements MigrationInterface {
  name = 'AddFavoritePlaceMetadata1700000103000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "passenger_favorite_places_categoria_enum" AS ENUM ('FAMILIA', 'LAZER', 'COMPRAS', 'SAUDE', 'OUTROS');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await qr.query(`ALTER TABLE "passenger_favorite_places" ADD COLUMN IF NOT EXISTS "categoria" "passenger_favorite_places_categoria_enum" NULL;`);
    await qr.query(`ALTER TABLE "passenger_favorite_places" ADD COLUMN IF NOT EXISTS "observacoes" TEXT NULL;`);
    await qr.query(`ALTER TABLE "passenger_favorite_places" ADD COLUMN IF NOT EXISTS "usage_count" INTEGER NOT NULL DEFAULT 0;`);
    await qr.query(`ALTER TABLE "passenger_favorite_places" ADD COLUMN IF NOT EXISTS "last_used_at" TIMESTAMP NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passenger_favorite_places" DROP COLUMN IF EXISTS "categoria";`);
    await qr.query(`ALTER TABLE "passenger_favorite_places" DROP COLUMN IF EXISTS "observacoes";`);
    await qr.query(`ALTER TABLE "passenger_favorite_places" DROP COLUMN IF EXISTS "usage_count";`);
    await qr.query(`ALTER TABLE "passenger_favorite_places" DROP COLUMN IF EXISTS "last_used_at";`);
    await qr.query(`DROP TYPE IF EXISTS "passenger_favorite_places_categoria_enum";`);
  }
}
