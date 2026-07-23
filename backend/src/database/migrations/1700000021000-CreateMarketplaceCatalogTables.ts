import { MigrationInterface, QueryRunner } from 'typeorm';

// Marketplace — quarto dos 5 domínios que o Analytics precisava mas não
// tinham entidade própria (o maior gap do roadmap: produtos, serviços,
// clube de benefícios, convênios, seguros, cursos, assinaturas, ofertas,
// pedidos, comissões). marketplace_partners já existia e não é tocado aqui.
// Nomes denormalizados (parceiroNome/itemNome) são colunas próprias — o
// mock original já funcionava assim (quem cria informa o nome junto do id,
// não é resolvido via join), então não há necessidade de lookup no service.
export class CreateMarketplaceCatalogTables1700000021000 implements MigrationInterface {
  name = 'CreateMarketplaceCatalogTables1700000021000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE marketplace_item_status_enum AS ENUM ('ATIVO','INATIVO');

      CREATE TABLE marketplace_products (
        id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id            UUID NOT NULL,
        nome                 VARCHAR(160) NOT NULL,
        sku                  VARCHAR(60),
        categoria            VARCHAR(100),
        subcategoria         VARCHAR(100),
        descricao            TEXT,
        fornecedor           VARCHAR(160),
        marca                VARCHAR(100),
        preco                DECIMAL(10,2) NOT NULL DEFAULT 0,
        preco_promocional    DECIMAL(10,2),
        comissao_percentual  DECIMAL(5,2) NOT NULL DEFAULT 0,
        valor_custo          DECIMAL(10,2) NOT NULL DEFAULT 0,
        quantidade           INT NOT NULL DEFAULT 0,
        estoque_minimo       INT NOT NULL DEFAULT 0,
        imagem_principal     TEXT,
        galeria              JSONB NOT NULL DEFAULT '[]',
        disponibilidade      JSONB NOT NULL,
        status               marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at           TIMESTAMP NOT NULL DEFAULT now(),
        updated_at           TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_products_tenant_id ON marketplace_products (tenant_id);

      CREATE TABLE marketplace_services (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID NOT NULL,
        nome                   VARCHAR(160) NOT NULL,
        categoria              VARCHAR(100),
        descricao              TEXT,
        valor                  DECIMAL(10,2) NOT NULL DEFAULT 0,
        tempo_medio_minutos    INT NOT NULL DEFAULT 0,
        fornecedor             VARCHAR(160),
        contato                VARCHAR(160),
        status                 marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_services_tenant_id ON marketplace_services (tenant_id);

      CREATE TABLE marketplace_benefits (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id             UUID NOT NULL,
        nome                  VARCHAR(160) NOT NULL,
        parceiro_id           UUID,
        parceiro_nome         VARCHAR(160),
        descricao             TEXT,
        percentual_desconto   DECIMAL(5,2) NOT NULL DEFAULT 0,
        publico               JSONB NOT NULL DEFAULT '[]',
        regras                TEXT,
        validade              DATE,
        status                marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at            TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_benefits_tenant_id ON marketplace_benefits (tenant_id);

      CREATE TYPE marketplace_agreement_type_enum AS ENUM ('EMPRESA','UNIVERSIDADE','ESCOLA','HOSPITAL','HOTEL','EVENTO','CLUBE','ASSOCIACAO');
      CREATE TABLE marketplace_agreements (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID NOT NULL,
        tipo                   marketplace_agreement_type_enum NOT NULL,
        nome                   VARCHAR(160) NOT NULL,
        cnpj                   VARCHAR(20),
        responsavel            VARCHAR(160),
        telefone               VARCHAR(20),
        email                  VARCHAR(160),
        condicoes_comerciais   TEXT,
        validade               DATE,
        status                 marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_agreements_tenant_id ON marketplace_agreements (tenant_id);

      CREATE TYPE marketplace_insurance_category_enum AS ENUM ('SEGURO_AUTO','SEGURO_APP','SEGURO_VIDA','PROTECAO_VEICULAR','ASSISTENCIA_24H','SEGURO_EMPRESARIAL');
      CREATE TABLE marketplace_insurances (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id             UUID NOT NULL,
        categoria             marketplace_insurance_category_enum NOT NULL,
        seguradora            VARCHAR(160) NOT NULL,
        produto               VARCHAR(160) NOT NULL,
        cobertura             TEXT,
        valor                 DECIMAL(10,2) NOT NULL DEFAULT 0,
        comissao_percentual   DECIMAL(5,2) NOT NULL DEFAULT 0,
        validade              DATE,
        status                marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at            TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_insurances_tenant_id ON marketplace_insurances (tenant_id);

      CREATE TYPE marketplace_course_format_enum AS ENUM ('PRESENCIAL','ONLINE','HIBRIDO');
      CREATE TABLE marketplace_courses (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID NOT NULL,
        titulo                 VARCHAR(160) NOT NULL,
        categoria              VARCHAR(100),
        instrutor              VARCHAR(160),
        descricao              TEXT,
        carga_horaria_horas    INT NOT NULL DEFAULT 0,
        certificado            BOOLEAN NOT NULL DEFAULT false,
        formato                marketplace_course_format_enum NOT NULL DEFAULT 'ONLINE',
        status                 marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_courses_tenant_id ON marketplace_courses (tenant_id);

      CREATE TYPE marketplace_subscription_period_enum AS ENUM ('MENSAL','TRIMESTRAL','ANUAL');
      CREATE TABLE marketplace_subscriptions (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id           UUID NOT NULL,
        nome                VARCHAR(160) NOT NULL,
        descricao           TEXT,
        valor               DECIMAL(10,2) NOT NULL DEFAULT 0,
        periodicidade       marketplace_subscription_period_enum NOT NULL DEFAULT 'MENSAL',
        beneficios          JSONB NOT NULL DEFAULT '[]',
        assinantes_ativos   INT NOT NULL DEFAULT 0,
        status              marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at          TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_subscriptions_tenant_id ON marketplace_subscriptions (tenant_id);

      CREATE TYPE marketplace_offer_target_enum AS ENUM ('PRODUTO','SERVICO');
      CREATE TYPE marketplace_offer_discount_enum AS ENUM ('PERCENTUAL','VALOR_FIXO');
      CREATE TABLE marketplace_offers (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id           UUID NOT NULL,
        nome                VARCHAR(160) NOT NULL,
        descricao           TEXT,
        tipo_alvo           marketplace_offer_target_enum NOT NULL,
        item_id             UUID NOT NULL,
        item_nome           VARCHAR(160) NOT NULL,
        tipo_desconto       marketplace_offer_discount_enum NOT NULL,
        desconto            DECIMAL(10,2) NOT NULL DEFAULT 0,
        validade            DATE,
        quantidade          INT,
        quantidade_usada    INT NOT NULL DEFAULT 0,
        disponibilidade     JSONB NOT NULL,
        status              marketplace_item_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at          TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_offers_tenant_id ON marketplace_offers (tenant_id);

      CREATE TYPE marketplace_order_status_enum AS ENUM ('PENDENTE','PAGO','PROCESSANDO','CONCLUIDO','CANCELADO');
      CREATE TYPE marketplace_order_item_type_enum AS ENUM ('PRODUTO','SERVICO');
      CREATE TYPE marketplace_order_payment_method_enum AS ENUM ('PIX','CARTAO_CREDITO','CARTAO_DEBITO','SALDO_CARTEIRA','BOLETO');
      CREATE TABLE marketplace_orders (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        numero                VARCHAR(40) NOT NULL UNIQUE,
        tenant_id             UUID NOT NULL,
        cliente_nome          VARCHAR(160) NOT NULL,
        tipo_item             marketplace_order_item_type_enum NOT NULL,
        item_id               UUID NOT NULL,
        item_nome             VARCHAR(160) NOT NULL,
        valor                 DECIMAL(10,2) NOT NULL DEFAULT 0,
        comissao_percentual   DECIMAL(5,2) NOT NULL DEFAULT 0,
        parceiro_id           UUID,
        parceiro_nome         VARCHAR(160),
        forma_pagamento       marketplace_order_payment_method_enum NOT NULL,
        status                marketplace_order_status_enum NOT NULL DEFAULT 'PENDENTE',
        created_at            TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_orders_tenant_id ON marketplace_orders (tenant_id);

      CREATE TYPE marketplace_commission_status_enum AS ENUM ('PENDENTE','PAGA');
      CREATE TABLE marketplace_commissions (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        parceiro_id    UUID,
        parceiro_nome  VARCHAR(160) NOT NULL,
        item_nome      VARCHAR(160) NOT NULL,
        percentual     DECIMAL(5,2) NOT NULL DEFAULT 0,
        valor_fixo     DECIMAL(10,2) NOT NULL DEFAULT 0,
        pedido_id      UUID,
        valor_gerado   DECIMAL(10,2) NOT NULL DEFAULT 0,
        status         marketplace_commission_status_enum NOT NULL DEFAULT 'PENDENTE',
        created_at     TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketplace_commissions_tenant_id ON marketplace_commissions (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS marketplace_commissions;
      DROP TYPE IF EXISTS marketplace_commission_status_enum;
      DROP TABLE IF EXISTS marketplace_orders;
      DROP TYPE IF EXISTS marketplace_order_payment_method_enum;
      DROP TYPE IF EXISTS marketplace_order_item_type_enum;
      DROP TYPE IF EXISTS marketplace_order_status_enum;
      DROP TABLE IF EXISTS marketplace_offers;
      DROP TYPE IF EXISTS marketplace_offer_discount_enum;
      DROP TYPE IF EXISTS marketplace_offer_target_enum;
      DROP TABLE IF EXISTS marketplace_subscriptions;
      DROP TYPE IF EXISTS marketplace_subscription_period_enum;
      DROP TABLE IF EXISTS marketplace_courses;
      DROP TYPE IF EXISTS marketplace_course_format_enum;
      DROP TABLE IF EXISTS marketplace_insurances;
      DROP TYPE IF EXISTS marketplace_insurance_category_enum;
      DROP TABLE IF EXISTS marketplace_agreements;
      DROP TYPE IF EXISTS marketplace_agreement_type_enum;
      DROP TABLE IF EXISTS marketplace_benefits;
      DROP TABLE IF EXISTS marketplace_services;
      DROP TABLE IF EXISTS marketplace_products;
      DROP TYPE IF EXISTS marketplace_item_status_enum;
    `);
  }
}
