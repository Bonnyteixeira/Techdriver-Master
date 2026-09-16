import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Enterprise Gold Definitivo — Marketing & Promoções: "Indique e Ganhe"
// tinha o tipo FRANQUIA_FRANQUIA no enum e na tela desde sempre, mas nenhum
// motor avaliava — só PASSAGEIRO_PASSAGEIRO/MOTORISTA_MOTORISTA (ver
// backend/src/referrals) tinham execução real. Mesmo padrão exato de
// driver_referrals/passenger_referrals: código único por tenant
// (tenants.referral_code), rastreio de quem indicou quem em tenant_referrals.
export class CreateTenantReferrals1700000164000 implements MigrationInterface {
  name = 'CreateTenantReferrals1700000164000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE tenants ADD COLUMN referral_code VARCHAR NULL;
      ALTER TABLE tenants ADD CONSTRAINT UQ_tenants_referral_code UNIQUE (referral_code);
      ALTER TABLE tenants ADD COLUMN referred_by_tenant_id UUID NULL REFERENCES tenants(id);

      CREATE TABLE tenant_referrals (
        id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        referrer_tenant_id      UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        referred_tenant_id      UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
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
        CONSTRAINT UQ_tenant_referrals_referred UNIQUE (referred_tenant_id)
      );
      CREATE INDEX IDX_tenant_referrals_referrer ON tenant_referrals (referrer_tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS tenant_referrals;
      ALTER TABLE tenants DROP COLUMN IF EXISTS referred_by_tenant_id;
      ALTER TABLE tenants DROP CONSTRAINT IF EXISTS UQ_tenants_referral_code;
      ALTER TABLE tenants DROP COLUMN IF EXISTS referral_code;
    `);
  }
}
