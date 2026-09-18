import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate 7 (Production Readiness): novo motivo de cancelamento automático
// quando uma franquia é suspensa/bloqueada (ver CorridasService
// .cancelarPendentesDoTenant, TenantsService.suspend/block). Aditivo — só
// adiciona um valor ao enum já existente, mesmo padrão da
// 1700000046000-FixWalletTransactionsTypeEnumDrift.
export class AddFranquiaSuspensaCancelamentoMotivo1700000153000 implements MigrationInterface {
  name = 'AddFranquiaSuspensaCancelamentoMotivo1700000153000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "corridas_cancelamento_motivo_enum" ADD VALUE IF NOT EXISTS 'FRANQUIA_SUSPENSA';
    `);
  }

  public async down(): Promise<void> {
    // Postgres não suporta remover valor de enum diretamente — mesma
    // decisão já documentada em FixWalletTransactionsTypeEnumDrift (down
    // é no-op; o valor extra fica inofensivo se não usado).
  }
}
