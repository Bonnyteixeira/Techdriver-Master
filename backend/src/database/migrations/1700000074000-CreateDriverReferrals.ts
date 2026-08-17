import { MigrationInterface, QueryRunner } from 'typeorm';

// Centro de Indicações do motorista (app mobile) — cada motorista ganha um
// código único (motoristas.referral_code) e pode indicar outros motoristas;
// o rastreio de quem indicou quem, o status do funil e a recompensa gerada
// ficam em driver_referrals, sempre vinculada ao tenant (BR-REF-011: cada
// motorista só vê as próprias indicações). BONUS já existe no enum do banco
// (wallet_transactions_type_enum) desde a criação original — só faltava ser
// declarado no TypeScript (ver TransactionType em wallet-transaction.entity.ts).
export class CreateDriverReferrals1700000074000 implements MigrationInterface {
  name = 'CreateDriverReferrals1700000074000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas ADD COLUMN referral_code VARCHAR NULL;
      ALTER TABLE motoristas ADD CONSTRAINT UQ_motoristas_referral_code UNIQUE (referral_code);
      ALTER TABLE motoristas ADD COLUMN referred_by_code VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN referred_by_driver_id UUID NULL REFERENCES motoristas(id);

      CREATE TABLE driver_referrals (
        id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id               UUID NOT NULL,
        referrer_motorista_id   UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        referred_motorista_id   UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        code_used               VARCHAR NOT NULL,
        status                  VARCHAR NOT NULL DEFAULT 'CADASTRADO',
        reward_type             VARCHAR NULL,
        reward_amount           DECIMAL(10,2) NULL,
        reward_status           VARCHAR NULL DEFAULT 'PENDENTE',
        wallet_transaction_id   UUID NULL,
        approved_at             TIMESTAMP NULL,
        paid_at                 TIMESTAMP NULL,
        observacoes             VARCHAR NULL,
        created_at              TIMESTAMP NOT NULL DEFAULT now(),
        updated_at              TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_driver_referrals_referred UNIQUE (referred_motorista_id)
      );
      CREATE INDEX IDX_driver_referrals_referrer ON driver_referrals (referrer_motorista_id);
      CREATE INDEX IDX_driver_referrals_tenant ON driver_referrals (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS driver_referrals;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS referred_by_driver_id;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS referred_by_code;
      ALTER TABLE motoristas DROP CONSTRAINT IF EXISTS UQ_motoristas_referral_code;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS referral_code;
    `);
  }
}
