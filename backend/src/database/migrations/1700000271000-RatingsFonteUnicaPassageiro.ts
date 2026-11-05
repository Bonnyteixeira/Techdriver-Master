import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  F7-05 / RN-066 — fonte única da nota do passageiro. A avaliação feita pelo
//  motorista (PATCH /corridas/:id/avaliar) ia só para corridas.rating_passageiro
//  e não para a tabela ratings; as duas rotas recalculavam passageiros.rating
//  cada uma a partir de uma fonte. Agora tudo vai para ratings:
//   • to_user_id passa a aceitar NULL (passageiro avulso, sem conta);
//   • avaliações que só existiam na corrida são copiadas para ratings.
//  O down volta o NOT NULL apagando apenas as linhas sem to_user_id (que o
//  schema antigo não comporta); as copiadas com to_user_id ficam — são
//  avaliações reais e continuam espelhadas em corridas.rating_passageiro.
// ─────────────────────────────────────────────────────────────────────────────
export class RatingsFonteUnicaPassageiro1700000271000 implements MigrationInterface {
  name = 'RatingsFonteUnicaPassageiro1700000271000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "ratings" ALTER COLUMN "to_user_id" DROP NOT NULL`);
    await qr.query(`
      INSERT INTO "ratings" ("tenant_id", "ride_id", "from_user_id", "to_user_id", "target", "score", "comment", "created_at")
      SELECT c."tenant_id", c."id", m."user_id", p."user_id", 'PASSENGER', c."rating_passageiro", c."comentario_passageiro",
             COALESCE(c."finalizado_at", c."updated_at", now())
      FROM "corridas" c
      JOIN "motoristas" m ON m."id" = c."motorista_id"
      JOIN "passageiros" p ON p."id" = c."passageiro_id"
      WHERE c."rating_passageiro" IS NOT NULL AND m."user_id" IS NOT NULL
      ON CONFLICT ("ride_id", "from_user_id", "target") DO NOTHING
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DELETE FROM "ratings" WHERE "to_user_id" IS NULL`);
    await qr.query(`ALTER TABLE "ratings" ALTER COLUMN "to_user_id" SET NOT NULL`);
  }
}
