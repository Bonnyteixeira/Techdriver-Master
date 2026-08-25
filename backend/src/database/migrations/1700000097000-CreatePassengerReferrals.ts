import { MigrationInterface, QueryRunner } from 'typeorm';

// Centro de Indicações reaproveitado pelo app passageiro (mobile/src/modules/
// shared/referrals) — espelha CreateDriverReferrals1700000074000. Diferente
// do motorista, `passageiros.referral_code`/`referred_by` já existiam desde
// AddPassengerOnboardingStructures (autocadastro sempre gerou um código e
// gravou o campo informativo de quem indicou) — só faltava a tabela de
// rastreio de status/recompensa em si, que é o que este código real fazia
// pelo motorista via driver_referrals e nunca existiu pro passageiro.
export class CreatePassengerReferrals1700000097000 implements MigrationInterface {
  name = 'CreatePassengerReferrals1700000097000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE passenger_referrals (
        id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id               UUID NOT NULL,
        referrer_passageiro_id  UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        referred_passageiro_id  UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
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
        CONSTRAINT UQ_passenger_referrals_referred UNIQUE (referred_passageiro_id)
      );
      CREATE INDEX IDX_passenger_referrals_referrer ON passenger_referrals (referrer_passageiro_id);
      CREATE INDEX IDX_passenger_referrals_tenant ON passenger_referrals (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS passenger_referrals;
    `);
  }
}
