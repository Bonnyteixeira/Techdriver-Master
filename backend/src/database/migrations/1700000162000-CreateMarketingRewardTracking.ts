import { MigrationInterface, QueryRunner } from 'typeorm';

// Missão Enterprise Gold — Marketing & Promoções (achado real: Fidelidade e
// Bônus para Motoristas nunca tiveram nenhum motor de execução — só CRUD de
// configuração, sem nada que detectasse a meta/nível batido e recompensasse
// de verdade). Duas tabelas de idempotência, mesmo raciocínio de
// `cupom_usos`/`driver_service_options`: um UNIQUE real é a última linha de
// defesa contra reprocessamento pagar duas vezes o mesmo bônus/nível —
// nunca confiar só no check em memória antes do INSERT.
export class CreateMarketingRewardTracking1700000162000 implements MigrationInterface {
  name = 'CreateMarketingRewardTracking1700000162000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE marketing_driver_bonus_rewards (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID NOT NULL,
        bonus_id               UUID NOT NULL REFERENCES marketing_driver_bonuses(id) ON DELETE CASCADE,
        motorista_id           UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        wallet_transaction_id  UUID,
        valor                  NUMERIC(10,2) NOT NULL,
        created_at             TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_marketing_driver_bonus_rewards_bonus_motorista UNIQUE (bonus_id, motorista_id)
      );
      CREATE INDEX IDX_marketing_driver_bonus_rewards_tenant_id ON marketing_driver_bonus_rewards (tenant_id);
      CREATE INDEX IDX_marketing_driver_bonus_rewards_motorista_id ON marketing_driver_bonus_rewards (motorista_id);

      CREATE TABLE marketing_loyalty_redemptions (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        program_id     UUID NOT NULL REFERENCES marketing_loyalty_programs(id) ON DELETE CASCADE,
        passageiro_id  UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        nivel_index    INT NOT NULL,
        recompensa_tipo         VARCHAR(30) NOT NULL,
        recompensa_descricao    TEXT NOT NULL,
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_marketing_loyalty_redemptions_program_passageiro_nivel UNIQUE (program_id, passageiro_id, nivel_index)
      );
      CREATE INDEX IDX_marketing_loyalty_redemptions_tenant_id ON marketing_loyalty_redemptions (tenant_id);
      CREATE INDEX IDX_marketing_loyalty_redemptions_passageiro_id ON marketing_loyalty_redemptions (passageiro_id);

      CREATE TABLE marketing_auto_promotion_dispatches (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        promotion_id   UUID NOT NULL REFERENCES marketing_auto_promotions(id) ON DELETE CASCADE,
        passageiro_id  UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        ciclo          VARCHAR(20) NOT NULL,
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_marketing_auto_promotion_dispatches_promo_pax_ciclo UNIQUE (promotion_id, passageiro_id, ciclo)
      );
      CREATE INDEX IDX_marketing_auto_promotion_dispatches_tenant_id ON marketing_auto_promotion_dispatches (tenant_id);
      CREATE INDEX IDX_marketing_auto_promotion_dispatches_passageiro_id ON marketing_auto_promotion_dispatches (passageiro_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS marketing_auto_promotion_dispatches;`);
    await qr.query(`DROP TABLE IF EXISTS marketing_loyalty_redemptions;`);
    await qr.query(`DROP TABLE IF EXISTS marketing_driver_bonus_rewards;`);
  }
}
