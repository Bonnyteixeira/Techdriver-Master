import { MigrationInterface, QueryRunner } from 'typeorm';

// Onboarding do passageiro — Etapa 05 (Métodos de Pagamento, BR-PASS-011) +
// fecha um gap arquitetural encontrado ao auditar o módulo: Passageiro não
// tinha `user_id` (vínculo com a conta de login), diferente de Motorista —
// sem isso nenhum endpoint self-service de passageiro (este módulo incluso)
// consegue resolver "de quem é essa sessão" a partir do JWT.
//
// `passenger_pix_keys` é só para reembolso/estorno/cashback — nunca usada
// pra cobrar corrida. `passenger_card_tokens` nunca guarda PAN/CVV, só o
// token devolvido pelo gateway (cifrado via encryptedColumn, mesmo tratamento
// de tenant_payment_providers.secret_key). `tenants.enabled_payment_methods`
// permite a Matriz/franquia restringir quais métodos o wizard mobile oferece
// (NULL = sem restrição, mesma filosofia de enabled_modules).
export class AddPassengerPaymentMethods1700000087000 implements MigrationInterface {
  name = 'AddPassengerPaymentMethods1700000087000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE passageiros ADD COLUMN user_id UUID;
      ALTER TABLE passageiros ADD COLUMN aceita_dinheiro BOOLEAN NOT NULL DEFAULT true;
      CREATE INDEX idx_passageiros_user_id ON passageiros(user_id);

      ALTER TABLE tenants ADD COLUMN enabled_payment_methods JSONB;

      CREATE TABLE passenger_pix_keys (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        passenger_id UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        key_type VARCHAR NOT NULL,
        key_value VARCHAR NOT NULL,
        is_principal BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_passenger_pix_keys_passenger_id ON passenger_pix_keys(passenger_id);

      CREATE TABLE passenger_card_tokens (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID NOT NULL,
        passenger_id UUID NOT NULL REFERENCES passageiros(id) ON DELETE CASCADE,
        tenant_payment_provider_id UUID,
        gateway_customer_id VARCHAR NOT NULL,
        gateway_token VARCHAR NOT NULL,
        brand VARCHAR,
        last4 VARCHAR,
        exp_month SMALLINT,
        exp_year SMALLINT,
        is_principal BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_passenger_card_tokens_passenger_id ON passenger_card_tokens(passenger_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS passenger_card_tokens;
      DROP TABLE IF EXISTS passenger_pix_keys;
      ALTER TABLE tenants DROP COLUMN IF EXISTS enabled_payment_methods;
      ALTER TABLE passageiros DROP COLUMN IF EXISTS aceita_dinheiro;
      ALTER TABLE passageiros DROP COLUMN IF EXISTS user_id;
    `);
  }
}
