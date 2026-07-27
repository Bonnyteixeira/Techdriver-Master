import { MigrationInterface, QueryRunner } from 'typeorm';

// Arquitetura multi-gateway oficial da plataforma: cada tenant (franquia ou
// Matriz) pode cadastrar quantos gateways quiser (payment_providers é o
// catálogo de tipos suportados, seedado abaixo; tenant_payment_providers é a
// credencial de cada instância configurada; payment_routing_rules decide qual
// usar por operação, já com coluna de prioridade pronta pra failover em
// versão futura). Nunca Tenant → Gateway direto — sempre Tenant → Regras →
// Payment Router → Gateway. `payments.tenant_payment_provider_id` rastreia
// qual gateway processou cada cobrança (necessário pro webhook validar com o
// segredo certo).
export class CreatePaymentProvidersTables1700000039000 implements MigrationInterface {
  name = 'CreatePaymentProvidersTables1700000039000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE payment_providers (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        code          VARCHAR(50) UNIQUE NOT NULL,
        nome          VARCHAR(100) NOT NULL,
        implementado  BOOLEAN NOT NULL DEFAULT false,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      INSERT INTO payment_providers (code, nome, implementado) VALUES
        ('ASAAS', 'Asaas', true),
        ('MERCADO_PAGO', 'Mercado Pago', true),
        ('PAGARME', 'Pagar.me', false),
        ('STRIPE', 'Stripe', false),
        ('PAGSEGURO', 'PagSeguro', false),
        ('CIELO', 'Cielo', false),
        ('REDE', 'Rede', false),
        ('GETNET', 'GetNet', false),
        ('IUGU', 'Iugu', false),
        ('OUTRO', 'Outro', false);

      CREATE TABLE tenant_payment_providers (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id       UUID,
        nome            VARCHAR(100) NOT NULL,
        fornecedor      VARCHAR(50) NOT NULL,
        ambiente        VARCHAR(20) NOT NULL DEFAULT 'Sandbox',
        public_key      VARCHAR(500),
        secret_key      VARCHAR(500),
        access_token    VARCHAR(500),
        webhook_secret  VARCHAR(500),
        url_callback    VARCHAR(500),
        descricao       VARCHAR(1000),
        servicos        JSONB NOT NULL DEFAULT '[]',
        status          VARCHAR(20) NOT NULL DEFAULT 'INATIVO',
        ultimo_teste    TIMESTAMP,
        created_at      TIMESTAMP NOT NULL DEFAULT now(),
        updated_at      TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_tenant_payment_providers_tenant_id ON tenant_payment_providers (tenant_id);

      CREATE TABLE payment_routing_rules (
        id                          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id                   UUID,
        operacao                    VARCHAR(50) NOT NULL,
        tenant_payment_provider_id  UUID NOT NULL REFERENCES tenant_payment_providers(id) ON DELETE CASCADE,
        prioridade                  INT NOT NULL DEFAULT 1,
        created_at                  TIMESTAMP NOT NULL DEFAULT now(),
        updated_at                  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_payment_routing_rules_tenant_id ON payment_routing_rules (tenant_id);
      CREATE UNIQUE INDEX UQ_payment_routing_rules_scope ON payment_routing_rules (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'), operacao, prioridade);

      ALTER TABLE payments ADD COLUMN tenant_payment_provider_id UUID REFERENCES tenant_payment_providers(id) ON DELETE SET NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE payments DROP COLUMN IF EXISTS tenant_payment_provider_id;
      DROP TABLE IF EXISTS payment_routing_rules;
      DROP TABLE IF EXISTS tenant_payment_providers;
      DROP TABLE IF EXISTS payment_providers;
    `);
  }
}
