import { MigrationInterface, QueryRunner } from 'typeorm';

// Payment Routing Engine — Fase 1 (diretriz oficial): substitui o modelo de
// uma linha por (tenant, operação, prioridade) por uma linha por (tenant,
// contexto de negócio, método de pagamento) com até 4 gateways em colunas de
// prioridade — nunca decidir o gateway só pelo método (o mesmo PIX pode
// apontar pra gateways diferentes conforme o contexto: corrida, serviço,
// assinatura, royalty, mensalidade). Recriada do zero (DROP+CREATE) porque
// ainda não existe nenhuma credencial de gateway real cadastrada em produção
// — nada a migrar.
export class RewritePaymentRoutingRulesEngine1700000041000 implements MigrationInterface {
  name = 'RewritePaymentRoutingRulesEngine1700000041000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS payment_routing_rules;

      CREATE TABLE payment_routing_rules (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id           UUID,
        contexto            VARCHAR(50) NOT NULL,
        metodo_pagamento    VARCHAR(50) NOT NULL,
        gateway_prioridade_1 UUID REFERENCES tenant_payment_providers(id) ON DELETE SET NULL,
        gateway_prioridade_2 UUID REFERENCES tenant_payment_providers(id) ON DELETE SET NULL,
        gateway_prioridade_3 UUID REFERENCES tenant_payment_providers(id) ON DELETE SET NULL,
        gateway_prioridade_4 UUID REFERENCES tenant_payment_providers(id) ON DELETE SET NULL,
        ativo               BOOLEAN NOT NULL DEFAULT true,
        created_at          TIMESTAMP NOT NULL DEFAULT now(),
        updated_at          TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_payment_routing_rules_tenant_id ON payment_routing_rules (tenant_id);
      CREATE UNIQUE INDEX UQ_payment_routing_rules_scope ON payment_routing_rules (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'), contexto, metodo_pagamento);

      -- Específicos da Efí (API Pix): certificado mTLS (.p12/.pem em base64,
      -- exigido em toda chamada) e a chave Pix já registrada na conta.
      -- Ficam nulos pra qualquer outro fornecedor.
      ALTER TABLE tenant_payment_providers ADD COLUMN certificado TEXT;
      ALTER TABLE tenant_payment_providers ADD COLUMN chave_pix VARCHAR(255);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE tenant_payment_providers DROP COLUMN IF EXISTS certificado;
      ALTER TABLE tenant_payment_providers DROP COLUMN IF EXISTS chave_pix;

      DROP TABLE IF EXISTS payment_routing_rules;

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
    `);
  }
}
