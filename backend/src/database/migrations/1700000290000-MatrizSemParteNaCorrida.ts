import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  D1 / DEC-01 (Etapa 6) — a Matriz não recebe por corrida: só mensalidade e
//  taxas fixas. As regras operacionais tinham `percentual_matriz` (padrão 5%)
//  que `liquidarRepasses` debitava da franquia como ROYALTY_RIDE_SPLIT a cada
//  corrida. A fatia da Matriz passa a ser da franquia (franquia += matriz,
//  matriz = 0) e o padrão da coluna vira 0. O valor anterior fica guardado em
//  `percentual_matriz_legado` para o down() devolver exatamente o que havia.
//  Lançamentos ROYALTY_RIDE_SPLIT já gravados não são tocados (histórico
//  contábil — DRE/Carteira Matriz continuam lendo o que aconteceu).
// ─────────────────────────────────────────────────────────────────────────────
export class MatrizSemParteNaCorrida1700000290000 implements MigrationInterface {
  name = 'MatrizSemParteNaCorrida1700000290000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "operational_rules" ADD COLUMN IF NOT EXISTS "percentual_matriz_legado" DECIMAL(5,2) NULL`);
    await qr.query(`
      UPDATE "operational_rules"
         SET "percentual_matriz_legado" = "percentual_matriz",
             "percentual_franquia" = "percentual_franquia" + "percentual_matriz",
             "percentual_matriz" = 0
       WHERE "percentual_matriz" <> 0
    `);
    await qr.query(`ALTER TABLE "operational_rules" ALTER COLUMN "percentual_matriz" SET DEFAULT 0`);
    await qr.query(`ALTER TABLE "operational_rules" ALTER COLUMN "percentual_franquia" SET DEFAULT 20`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "operational_rules" ALTER COLUMN "percentual_franquia" SET DEFAULT 15`);
    await qr.query(`ALTER TABLE "operational_rules" ALTER COLUMN "percentual_matriz" SET DEFAULT 5`);
    await qr.query(`
      UPDATE "operational_rules"
         SET "percentual_franquia" = "percentual_franquia" - "percentual_matriz_legado",
             "percentual_matriz" = "percentual_matriz_legado"
       WHERE "percentual_matriz_legado" IS NOT NULL
    `);
    await qr.query(`ALTER TABLE "operational_rules" DROP COLUMN IF EXISTS "percentual_matriz_legado"`);
  }
}
