import { MigrationInterface, QueryRunner } from 'typeorm';

// RN-055 / RN-057 — taxa de cancelamento (e de no-show) calculada no
// servidor pela categoria: `taxa_cancelamento` é o valor devido, gravado no
// mesmo UPDATE que cancela a corrida; `taxa_cancelamento_cobrada` é o que o
// saldo da carteira do passageiro cobriu (e foi repassado ao motorista).
export class TaxaCancelamento1700000261000 implements MigrationInterface {
  name = 'TaxaCancelamento1700000261000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "taxa_cancelamento" numeric(10,2)`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "taxa_cancelamento_cobrada" numeric(10,2)`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "taxa_cancelamento_cobrada"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "taxa_cancelamento"`);
  }
}
