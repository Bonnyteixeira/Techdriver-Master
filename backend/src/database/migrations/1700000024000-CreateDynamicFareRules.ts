import { MigrationInterface, QueryRunner } from 'typeorm';

// Fase 2 item 4 do roadmap: o item original ("tarifas-dinamicas: trocar
// data.ts local por pricing.service.ts, já real") presumia que era o mesmo
// conceito de backend/src/pricing-rules — não é. PricingRule é UMA fórmula
// de tarifa base ativa por tenant (bandeirada + R$/km + R$/min); esta tela
// gerencia VÁRIAS regras nomeadas de acréscimo percentual por dia da
// semana + janela de horário, com aplicação a categorias específicas —
// modelagem nova (mais Fase 3 que Fase 2 de fato).
export class CreateDynamicFareRules1700000024000 implements MigrationInterface {
  name = 'CreateDynamicFareRules1700000024000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE dynamic_fare_rules_status_enum AS ENUM ('ATIVO','INATIVO');
      CREATE TYPE dynamic_fare_rules_aplicacao_enum AS ENUM ('TODAS','ESPECIFICAS');
      CREATE TABLE dynamic_fare_rules (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        nome           VARCHAR(160) NOT NULL,
        descricao      TEXT,
        status         dynamic_fare_rules_status_enum NOT NULL DEFAULT 'ATIVO',
        dias           JSONB NOT NULL DEFAULT '[]',
        horarios       JSONB NOT NULL DEFAULT '[]',
        aplicacao      dynamic_fare_rules_aplicacao_enum NOT NULL DEFAULT 'TODAS',
        categorias_ids JSONB NOT NULL DEFAULT '[]',
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        updated_at     TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_dynamic_fare_rules_tenant_id ON dynamic_fare_rules (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS dynamic_fare_rules;
      DROP TYPE IF EXISTS dynamic_fare_rules_aplicacao_enum;
      DROP TYPE IF EXISTS dynamic_fare_rules_status_enum;
    `);
  }
}
