import { MigrationInterface, QueryRunner } from 'typeorm';

// Carteira do passageiro (tela Solicitar Corrida — forma de pagamento
// "Carteira"): adiciona PASSENGER ao enum de dono de carteira já usado por
// DRIVER/TENANT, e cria wallet_topups (recarga real via Pix — cobrança de
// cartão nunca foi ligada ao gateway em nenhum lugar do sistema, decisão
// explícita de não construir isso agora, ver WalletTopup entity).
export class AddPassengerWallet1700000090000 implements MigrationInterface {
  name = 'AddPassengerWallet1700000090000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE wallets_owner_type_enum ADD VALUE IF NOT EXISTS 'PASSENGER';`);

    await qr.query(`
      CREATE TYPE wallet_topups_status_enum AS ENUM ('PENDENTE','APROVADO','CANCELADO');
      CREATE TABLE wallet_topups (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL,
        wallet_id UUID NOT NULL,
        passenger_id UUID NOT NULL,
        amount DECIMAL(12,2) NOT NULL,
        status wallet_topups_status_enum NOT NULL DEFAULT 'PENDENTE',
        tenant_payment_provider_id UUID NULL,
        external_id VARCHAR NULL,
        pix_qr_code TEXT NULL,
        pix_payload TEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_wallet_topups_passenger ON wallet_topups(passenger_id);
      CREATE INDEX idx_wallet_topups_external_id ON wallet_topups(external_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS wallet_topups;`);
    await qr.query(`DROP TYPE IF EXISTS wallet_topups_status_enum;`);
    // Postgres não suporta remover valor de enum — a reversão de
    // ADD VALUE 'PASSENGER' fica documentada aqui, não executada (mesmo
    // padrão já usado em 1700000046000-FixWalletTransactionsTypeEnumDrift).
  }
}
