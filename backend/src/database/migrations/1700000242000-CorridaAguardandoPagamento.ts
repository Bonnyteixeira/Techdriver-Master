import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  EST-07 — estado explícito `AGUARDANDO_PAGAMENTO` (pré-autorização do
//  cartão) entre SOLICITADA e BUSCANDO_MOTORISTA. Antes a corrida ficava em
//  SOLICITADA durante a cobrança e "pulava" direto para a busca.
//
//  `ALTER TYPE ... ADD VALUE` fica sozinho nesta migration (o valor novo não
//  pode ser usado na mesma transação em que foi criado; migrationsTransactionMode
//  'each' dá uma transação por migration).
//  `down()`: Postgres não tem DROP VALUE — recria o tipo sem o valor (mesmo
//  padrão de 1700000043000), devolvendo a SOLICITADA as corridas que estiverem
//  no meio da pré-autorização.
// ─────────────────────────────────────────────────────────────────────────────
export class CorridaAguardandoPagamento1700000242000 implements MigrationInterface {
  name = 'CorridaAguardandoPagamento1700000242000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE "corridas_status_enum" ADD VALUE IF NOT EXISTS 'AGUARDANDO_PAGAMENTO' BEFORE 'BUSCANDO_MOTORISTA'`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`UPDATE "corridas" SET "status" = 'SOLICITADA' WHERE "status" = 'AGUARDANDO_PAGAMENTO'`);
    await qr.query(`ALTER TABLE "corridas" ALTER COLUMN "status" DROP DEFAULT`);
    await qr.query(`ALTER TYPE "corridas_status_enum" RENAME TO "corridas_status_enum_old"`);
    await qr.query(
      `CREATE TYPE "corridas_status_enum" AS ENUM ('SOLICITADA', 'BUSCANDO_MOTORISTA', 'MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO', 'FINALIZADA', 'CANCELADA')`,
    );
    await qr.query(
      `ALTER TABLE "corridas" ALTER COLUMN "status" TYPE "corridas_status_enum" USING "status"::text::"corridas_status_enum"`,
    );
    await qr.query(`ALTER TABLE "corridas" ALTER COLUMN "status" SET DEFAULT 'SOLICITADA'`);
    await qr.query(`DROP TYPE "corridas_status_enum_old"`);
  }
}
