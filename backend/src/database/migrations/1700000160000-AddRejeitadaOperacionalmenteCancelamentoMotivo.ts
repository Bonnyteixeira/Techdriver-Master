import { MigrationInterface, QueryRunner } from 'typeorm';

// Missão Enterprise Gold Final (Serviços Personalizados) — achado M: fechar
// C2 de verdade (exigirAprovacaoOperacional) expôs que uma REJEIÇÃO
// operacional deixava a corrida presa pra sempre em SOLICITADA (nenhum
// motivo de cancelamento cobria esse caso). Aditivo — só adiciona um valor
// ao enum já existente, mesmo padrão da 1700000153000-AddFranquiaSuspensaCancelamentoMotivo
// e da 1700000046000-FixWalletTransactionsTypeEnumDrift.
export class AddRejeitadaOperacionalmenteCancelamentoMotivo1700000160000 implements MigrationInterface {
  name = 'AddRejeitadaOperacionalmenteCancelamentoMotivo1700000160000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "corridas_cancelamento_motivo_enum" ADD VALUE IF NOT EXISTS 'REJEITADA_OPERACIONALMENTE';
    `);
  }

  public async down(): Promise<void> {
    // Postgres não suporta remover valor de enum diretamente — mesma decisão
    // já documentada em FixWalletTransactionsTypeEnumDrift (down é no-op; o
    // valor extra fica inofensivo se não usado).
  }
}
