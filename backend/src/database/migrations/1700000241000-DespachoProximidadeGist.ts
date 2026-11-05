import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  D9 — filtro de proximidade do despacho no Postgres com índice GIST (ver
//  dispatch/busca-proximidade.ts).
//
//  • Fallback (sempre): extensões `cube` + `earthdistance` (já disponíveis na
//    imagem postgres:16-alpine) e índice GIST em
//    `ll_to_earth(latitude, longitude)` de `tracking_locations`.
//  • PostGIS (só se a extensão estiver DISPONÍVEL no servidor — B-06): cria a
//    extensão e o índice GIST na expressão geography da posição. Na imagem
//    atual a extensão não existe e este passo é pulado sem erro; depois da
//    troca para `postgis/postgis:16-3.5-alpine`, uma migration nova liga o
//    PostGIS (esta não roda de novo).
//  `down()` remove só o que esta migration criou (as extensões ficam: outras
//  estruturas podem depender delas e removê-las não devolve nada).
// ─────────────────────────────────────────────────────────────────────────────
export class DespachoProximidadeGist1700000241000 implements MigrationInterface {
  name = 'DespachoProximidadeGist1700000241000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`CREATE EXTENSION IF NOT EXISTS cube`);
    await qr.query(`CREATE EXTENSION IF NOT EXISTS earthdistance`);
    await qr.query(
      `CREATE INDEX IF NOT EXISTS "idx_tracking_earth_gist" ON "tracking_locations" USING gist (ll_to_earth(latitude, longitude))`,
    );

    const postgis = await qr.query(`SELECT 1 FROM pg_available_extensions WHERE name = 'postgis'`);
    if (postgis.length > 0) {
      await qr.query(`CREATE EXTENSION IF NOT EXISTS postgis`);
      await qr.query(
        `CREATE INDEX IF NOT EXISTS "idx_tracking_geog_gist" ON "tracking_locations"
           USING gist ((ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography))`,
      );
    }
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "idx_tracking_geog_gist"`);
    await qr.query(`DROP INDEX IF EXISTS "idx_tracking_earth_gist"`);
  }
}
