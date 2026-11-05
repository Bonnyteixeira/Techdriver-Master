import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  F7-03 / RN-066 — tags na avaliação (ex.: DIRECAO_SEGURA, CARRO_LIMPO). Os
//  códigos válidos ficam no catálogo do código (ratings/rating-tags.ts); a
//  coluna só guarda o que o service já validou.
// ─────────────────────────────────────────────────────────────────────────────
export class RatingsTags1700000272000 implements MigrationInterface {
  name = 'RatingsTags1700000272000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "ratings" ADD COLUMN IF NOT EXISTS "tags" text[] NOT NULL DEFAULT '{}'`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "ratings" DROP COLUMN IF EXISTS "tags"`);
  }
}
