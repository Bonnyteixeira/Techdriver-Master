import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-077 — atributos da categoria que o passageiro vê antes de pedir:
//  capacidade de passageiros, quantidade de bagagens e se aceita pet.
//  Decisão da franquia (cadastro da categoria no painel). NULL = não
//  informado (o app não mostra nada, em vez de inventar um número).
// ─────────────────────────────────────────────────────────────────────────────

export class CategoriaCapacidadePetBagagem1700000232000 implements MigrationInterface {
  name = 'CategoriaCapacidadePetBagagem1700000232000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE "service_categories"
        ADD COLUMN IF NOT EXISTS "max_passengers" integer NULL,
        ADD COLUMN IF NOT EXISTS "max_luggage" integer NULL,
        ADD COLUMN IF NOT EXISTS "allows_pets" boolean NOT NULL DEFAULT false
    `);
    await qr.query(`
      ALTER TABLE "service_categories"
        ADD CONSTRAINT "CHK_service_categories_max_passengers" CHECK ("max_passengers" IS NULL OR "max_passengers" BETWEEN 1 AND 60),
        ADD CONSTRAINT "CHK_service_categories_max_luggage" CHECK ("max_luggage" IS NULL OR "max_luggage" BETWEEN 0 AND 60)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE "service_categories"
        DROP CONSTRAINT IF EXISTS "CHK_service_categories_max_luggage",
        DROP CONSTRAINT IF EXISTS "CHK_service_categories_max_passengers"
    `);
    await qr.query(`
      ALTER TABLE "service_categories"
        DROP COLUMN IF EXISTS "allows_pets",
        DROP COLUMN IF EXISTS "max_luggage",
        DROP COLUMN IF EXISTS "max_passengers"
    `);
  }
}
