import { MigrationInterface, QueryRunner } from 'typeorm';

// Divergência pré-existente entre a migration original (1700000002000) e a
// entidade DriverSubscription: a tabela tinha tenant_id NOT NULL/created_at/
// updated_at que a entidade nunca declarou (tenantId de uma assinatura é
// resolvido via join com o motorista dono dela — ver
// BillingPlansService.findSubscriptionsByTenant — não denormalizado na
// própria linha), e um enum de status (ATIVO/SUSPENSO/CANCELADO/INADIMPLENTE)
// diferente do usado em código e no frontend (ATIVO/INATIVO/EXPIRADO/
// CANCELADO). Passou despercebido até agora porque a tabela nunca teve uma
// linha inserida de verdade — o primeiro INSERT real (ao ligar a tela
// Assinaturas a dados reais) falhou com "null value in column tenant_id
// violates not-null constraint". Tabela confirmada vazia (0 linhas) antes
// desta migration, então a conversão de enum é segura.
export class FixDriverSubscriptionsSchemaDrift1700000017000 implements MigrationInterface {
  name = 'FixDriverSubscriptionsSchemaDrift1700000017000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE driver_subscriptions
        DROP COLUMN IF EXISTS tenant_id,
        DROP COLUMN IF EXISTS created_at,
        DROP COLUMN IF EXISTS updated_at;

      ALTER TABLE driver_subscriptions ALTER COLUMN status DROP DEFAULT;
      ALTER TABLE driver_subscriptions ALTER COLUMN status TYPE VARCHAR USING status::text;
      DROP TYPE driver_subscriptions_status_enum;
      CREATE TYPE driver_subscriptions_status_enum AS ENUM ('ATIVO', 'INATIVO', 'EXPIRADO', 'CANCELADO');
      ALTER TABLE driver_subscriptions
        ALTER COLUMN status TYPE driver_subscriptions_status_enum USING status::driver_subscriptions_status_enum,
        ALTER COLUMN status SET DEFAULT 'ATIVO';
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE driver_subscriptions ALTER COLUMN status DROP DEFAULT;
      ALTER TABLE driver_subscriptions ALTER COLUMN status TYPE VARCHAR USING status::text;
      DROP TYPE driver_subscriptions_status_enum;
      CREATE TYPE driver_subscriptions_status_enum AS ENUM ('ATIVO', 'SUSPENSO', 'CANCELADO', 'INADIMPLENTE');
      ALTER TABLE driver_subscriptions
        ALTER COLUMN status TYPE driver_subscriptions_status_enum USING status::driver_subscriptions_status_enum,
        ALTER COLUMN status SET DEFAULT 'ATIVO';

      ALTER TABLE driver_subscriptions
        ADD COLUMN tenant_id UUID,
        ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT now(),
        ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT now();
    `);
  }
}
