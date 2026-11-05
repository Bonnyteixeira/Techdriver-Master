import { MigrationInterface, QueryRunner } from 'typeorm';

// P0-04 / F3-13 — corrida cuja cobrança do cartão foi recusada e o passageiro
// não fez nova tentativa dentro da janela é cancelada com motivo próprio
// (antes virava PROBLEMA_TECNICO, indistinguível de falha da plataforma).
export class PagamentoRecusadoCancelamentoMotivo1700000203000 implements MigrationInterface {
  name = 'PagamentoRecusadoCancelamentoMotivo1700000203000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE "corridas_cancelamento_motivo_enum" ADD VALUE IF NOT EXISTS 'PAGAMENTO_RECUSADO'`);
  }

  public async down(qr: QueryRunner): Promise<void> {
    // Postgres não remove valor de enum (mesma decisão de
    // 1700000160000): os registros voltam ao motivo anterior e o valor extra
    // fica inofensivo no tipo.
    await qr.query(`UPDATE "corridas" SET "cancelamento_motivo" = 'PROBLEMA_TECNICO' WHERE "cancelamento_motivo"::text = 'PAGAMENTO_RECUSADO'`);
  }
}
