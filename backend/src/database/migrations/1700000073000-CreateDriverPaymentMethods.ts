import { MigrationInterface, QueryRunner } from 'typeorm';

// Formas de Recebimento (contas bancárias + chaves Pix, várias por
// motorista, uma marcada Principal) — ver DriverBankAccount/DriverPixKey.
// O motorista já informa UM conjunto de dados bancários e UMA chave Pix no
// wizard de autocadastro (motoristas.bank/agency/account/account_type e
// motoristas.pix_key/pix_key_type) — o INSERT...SELECT abaixo migra esse
// dado real como o primeiro registro Principal de cada motorista, nunca
// descarta o que já foi cadastrado.
export class CreateDriverPaymentMethods1700000073000 implements MigrationInterface {
  name = 'CreateDriverPaymentMethods1700000073000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE driver_bank_accounts (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        driver_id     UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        bank_code     VARCHAR NULL,
        bank_name     VARCHAR NOT NULL,
        account_type  VARCHAR NOT NULL DEFAULT 'CORRENTE',
        agency        VARCHAR NOT NULL,
        account       VARCHAR NOT NULL,
        account_digit VARCHAR NULL,
        holder_name   VARCHAR NOT NULL,
        holder_cpf    VARCHAR NOT NULL,
        is_principal  BOOLEAN NOT NULL DEFAULT false,
        created_at    TIMESTAMP NOT NULL DEFAULT now(),
        updated_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_driver_bank_accounts_driver_id ON driver_bank_accounts (driver_id);

      CREATE TABLE driver_pix_keys (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        driver_id     UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        key_type      VARCHAR NOT NULL,
        key_value     VARCHAR NOT NULL,
        is_principal  BOOLEAN NOT NULL DEFAULT false,
        created_at    TIMESTAMP NOT NULL DEFAULT now(),
        updated_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_driver_pix_keys_driver_id ON driver_pix_keys (driver_id);

      INSERT INTO driver_bank_accounts (tenant_id, driver_id, bank_name, account_type, agency, account, holder_name, holder_cpf, is_principal)
      SELECT
        m.tenant_id, m.id, m.bank,
        CASE WHEN UPPER(COALESCE(m.account_type, '')) = 'POUPANCA' THEN 'POUPANCA' ELSE 'CORRENTE' END,
        m.agency, m.account, m.name, m.cpf, true
      FROM motoristas m
      WHERE m.bank IS NOT NULL AND m.agency IS NOT NULL AND m.account IS NOT NULL;

      INSERT INTO driver_pix_keys (tenant_id, driver_id, key_type, key_value, is_principal)
      SELECT
        m.tenant_id, m.id,
        CASE UPPER(COALESCE(m.pix_key_type, ''))
          WHEN 'CPF' THEN 'CPF' WHEN 'EMAIL' THEN 'EMAIL' WHEN 'PHONE' THEN 'PHONE'
          ELSE 'RANDOM'
        END,
        m.pix_key, true
      FROM motoristas m
      WHERE m.pix_key IS NOT NULL;

      ALTER TYPE siem_events_action_enum ADD VALUE IF NOT EXISTS 'PAYMENT_METHOD_CHANGED';
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS driver_pix_keys;
      DROP TABLE IF EXISTS driver_bank_accounts;
    `);
    // Postgres não suporta DROP VALUE de enum — mesma limitação já
    // documentada em 1700000046000/1700000071000, sem down real pra isso.
  }
}
