import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Gestão Operacional — submódulo Saques. Fluxo completo com 6 estados,
// referenciando a carteira (wallets) e o motorista (motoristas).
export class CreateWithdrawalRequests1700000044000 implements MigrationInterface {
  name = 'CreateWithdrawalRequests1700000044000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE withdrawal_requests (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id        UUID NOT NULL,
        driver_id        UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        wallet_id        UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
        amount           DECIMAL(12,2) NOT NULL,
        pix_key          VARCHAR(255) NOT NULL,
        status           VARCHAR(20) NOT NULL DEFAULT 'SOLICITADO',
        motivo_rejeicao  VARCHAR(500),
        aprovado_por     UUID,
        aprovado_em      TIMESTAMP,
        processado_em    TIMESTAMP,
        pago_em          TIMESTAMP,
        created_at       TIMESTAMP NOT NULL DEFAULT now(),
        updated_at       TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_withdrawal_requests_tenant_id ON withdrawal_requests (tenant_id);
      CREATE INDEX IDX_withdrawal_requests_driver_id ON withdrawal_requests (driver_id);
      CREATE INDEX IDX_withdrawal_requests_status ON withdrawal_requests (status);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS withdrawal_requests;`);
  }
}
