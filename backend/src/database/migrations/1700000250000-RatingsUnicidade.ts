import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  P1-07 / RN-066 — uma avaliação por (corrida, autor, alvo). Até aqui a
//  unicidade era só um findOne antes do INSERT: dois POSTs simultâneos
//  gravavam duas linhas e a média do motorista contava a mesma corrida duas
//  vezes. Duplicatas antigas são removidas mantendo a primeira (a mais antiga),
//  que é a que o app sempre exibiu como "já avaliada".
// ─────────────────────────────────────────────────────────────────────────────
export class RatingsUnicidade1700000250000 implements MigrationInterface {
  name = 'RatingsUnicidade1700000250000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DELETE FROM "ratings" r
      USING "ratings" o
      WHERE r."ride_id" = o."ride_id" AND r."from_user_id" = o."from_user_id" AND r."target" = o."target"
        AND (r."created_at", r."id") > (o."created_at", o."id")
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ratings_ride_from_target" ON "ratings" ("ride_id", "from_user_id", "target")`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "UQ_ratings_ride_from_target"`);
  }
}
