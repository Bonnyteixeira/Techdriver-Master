import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Serviços Personalizados — primeiro dos 5 domínios do Analytics que
// não tinham nenhuma entidade própria (fase 3 do roadmap). Campos livres de
// configuração (precificação, compatibilidade, distribuição financeira,
// regras, áreas geográficas) ficam em `config` JSONB — nunca filtrados via
// SQL, mesmo padrão de DriverBillingPlan.payment_config/Tenant.enabled_modules.
export class CreateCustomServicesTables1700000018000 implements MigrationInterface {
  name = 'CreateCustomServicesTables1700000018000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE custom_service_categories_status_enum AS ENUM ('ATIVO', 'INATIVO');
      CREATE TABLE custom_service_categories (
        id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id  UUID NOT NULL,
        nome       VARCHAR(120) NOT NULL,
        icone      VARCHAR(60) NOT NULL DEFAULT 'Gift',
        cor        VARCHAR(9) NOT NULL DEFAULT '#0055FF',
        ordem      INT NOT NULL DEFAULT 0,
        status     custom_service_categories_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_custom_service_categories_tenant_id ON custom_service_categories (tenant_id);

      CREATE TYPE custom_services_disponibilidade_enum AS ENUM ('PASSAGEIRO', 'MOTORISTA', 'AMBOS');
      CREATE TYPE custom_services_status_enum AS ENUM ('ATIVO', 'INATIVO', 'ARQUIVADO');
      CREATE TABLE custom_services (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        nome           VARCHAR(160) NOT NULL,
        nome_interno   VARCHAR(160),
        codigo         VARCHAR(40),
        descricao      TEXT,
        categoria_id   UUID,
        icone          VARCHAR(60) NOT NULL DEFAULT 'Gift',
        cor            VARCHAR(9) NOT NULL DEFAULT '#0055FF',
        ordem          INT NOT NULL DEFAULT 0,
        disponibilidade custom_services_disponibilidade_enum NOT NULL DEFAULT 'AMBOS',
        status         custom_services_status_enum NOT NULL DEFAULT 'ATIVO',
        config         JSONB NOT NULL DEFAULT '{}',
        utilizacao     INT NOT NULL DEFAULT 0,
        receita        DECIMAL(10,2) NOT NULL DEFAULT 0,
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        updated_at     TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_custom_services_tenant_id ON custom_services (tenant_id);
      CREATE INDEX IDX_custom_services_status ON custom_services (status);
      CREATE INDEX IDX_custom_services_categoria_id ON custom_services (categoria_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS custom_services;
      DROP TYPE IF EXISTS custom_services_status_enum;
      DROP TYPE IF EXISTS custom_services_disponibilidade_enum;
      DROP TABLE IF EXISTS custom_service_categories;
      DROP TYPE IF EXISTS custom_service_categories_status_enum;
    `);
  }
}
