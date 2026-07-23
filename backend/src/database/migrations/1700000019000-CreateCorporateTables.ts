import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Corporativo/Multi-Empresa (mobilidade B2B) — segundo dos 5 domínios
// que o Analytics precisava mas não tinham nenhuma entidade própria. Nomes
// "empresa"/"funcionário"/"centro de custo" resolvidos via JOIN no service
// (não denormalizados na linha), mesmo padrão de billing-plans.service.ts
// (findSubscriptionsByTenant).
export class CreateCorporateTables1700000019000 implements MigrationInterface {
  name = 'CreateCorporateTables1700000019000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE corporate_companies_status_enum AS ENUM ('ATIVA', 'INATIVA');
      CREATE TYPE corporate_companies_forma_pagamento_enum AS ENUM ('BOLETO', 'PIX', 'CARTAO_CREDITO', 'TRANSFERENCIA');
      CREATE TABLE corporate_companies (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id             UUID NOT NULL,
        razao_social          VARCHAR(200) NOT NULL,
        nome_fantasia         VARCHAR(160) NOT NULL,
        cnpj                  VARCHAR(20) NOT NULL,
        inscricao_estadual    VARCHAR(30),
        inscricao_municipal   VARCHAR(30),
        responsavel           VARCHAR(160),
        cargo                 VARCHAR(100),
        ddd                   VARCHAR(4),
        telefone              VARCHAR(20),
        whatsapp              VARCHAR(20),
        email                 VARCHAR(160),
        cep                   VARCHAR(9),
        endereco              VARCHAR(200),
        numero                VARCHAR(20),
        complemento           VARCHAR(80),
        bairro                VARCHAR(120),
        cidade                VARCHAR(120),
        estado                VARCHAR(2),
        limite_credito        DECIMAL(12,2) NOT NULL DEFAULT 0,
        forma_pagamento       corporate_companies_forma_pagamento_enum NOT NULL DEFAULT 'BOLETO',
        dia_fechamento        SMALLINT NOT NULL DEFAULT 1,
        dia_vencimento        SMALLINT NOT NULL DEFAULT 10,
        status                corporate_companies_status_enum NOT NULL DEFAULT 'ATIVA',
        portal_ativo          BOOLEAN NOT NULL DEFAULT false,
        portal_email          VARCHAR(160),
        created_at            TIMESTAMP NOT NULL DEFAULT now(),
        updated_at            TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_companies_tenant_id ON corporate_companies (tenant_id);

      CREATE TYPE corporate_contracts_status_enum AS ENUM ('ATIVO', 'SUSPENSO', 'ENCERRADO', 'VENCIDO');
      CREATE TABLE corporate_contracts (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NOT NULL,
        empresa_id        UUID NOT NULL,
        numero            VARCHAR(60) NOT NULL,
        data_inicial      DATE NOT NULL,
        data_final        DATE NOT NULL,
        valor_contratado  DECIMAL(12,2) NOT NULL DEFAULT 0,
        observacoes       TEXT,
        arquivos          JSONB NOT NULL DEFAULT '[]',
        status            corporate_contracts_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_contracts_tenant_id ON corporate_contracts (tenant_id);
      CREATE INDEX IDX_corporate_contracts_empresa_id ON corporate_contracts (empresa_id);

      CREATE TYPE corporate_status_item_enum AS ENUM ('ATIVO', 'INATIVO');
      CREATE TABLE corporate_cost_centers (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NOT NULL,
        empresa_id  UUID NOT NULL,
        codigo      VARCHAR(40) NOT NULL,
        nome        VARCHAR(160) NOT NULL,
        descricao   TEXT,
        gestor      VARCHAR(160),
        status      corporate_status_item_enum NOT NULL DEFAULT 'ATIVO',
        created_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_cost_centers_tenant_id ON corporate_cost_centers (tenant_id);
      CREATE INDEX IDX_corporate_cost_centers_empresa_id ON corporate_cost_centers (empresa_id);

      CREATE TABLE corporate_employees (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID NOT NULL,
        empresa_id             UUID NOT NULL,
        centro_custo_id        UUID,
        nome                   VARCHAR(160) NOT NULL,
        cpf                    VARCHAR(20),
        email                  VARCHAR(160),
        telefone               VARCHAR(20),
        cargo                  VARCHAR(100),
        departamento           VARCHAR(100),
        limite_valor_diario    DECIMAL(10,2) NOT NULL DEFAULT 0,
        limite_valor_mensal    DECIMAL(10,2) NOT NULL DEFAULT 0,
        limite_qtd_corridas    INT NOT NULL DEFAULT 0,
        horario_inicio         VARCHAR(5),
        horario_fim            VARCHAR(5),
        status                 corporate_status_item_enum NOT NULL DEFAULT 'ATIVO',
        created_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_employees_tenant_id ON corporate_employees (tenant_id);
      CREATE INDEX IDX_corporate_employees_empresa_id ON corporate_employees (empresa_id);

      CREATE TABLE corporate_usage_rules (
        empresa_id  UUID PRIMARY KEY,
        tenant_id   UUID NOT NULL,
        permissoes  JSONB NOT NULL,
        restricoes  JSONB NOT NULL
      );

      CREATE TYPE corporate_request_type_enum AS ENUM ('INDIVIDUAL', 'TERCEIROS', 'AGENDAMENTO', 'RECORRENTE');
      CREATE TYPE corporate_request_status_enum AS ENUM ('PENDENTE', 'APROVADA', 'REJEITADA', 'CONVERTIDA');
      CREATE TABLE corporate_ride_requests (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id          UUID NOT NULL,
        empresa_id         UUID NOT NULL,
        funcionario_id     UUID NOT NULL,
        tipo               corporate_request_type_enum NOT NULL,
        origem             VARCHAR(200) NOT NULL,
        destino            VARCHAR(200) NOT NULL,
        data_hora          TIMESTAMP NOT NULL,
        para_terceiro_nome VARCHAR(160),
        dias_recorrencia   JSONB NOT NULL DEFAULT '[]',
        status             corporate_request_status_enum NOT NULL DEFAULT 'PENDENTE',
        created_at         TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_ride_requests_tenant_id ON corporate_ride_requests (tenant_id);
      CREATE INDEX IDX_corporate_ride_requests_empresa_id ON corporate_ride_requests (empresa_id);

      CREATE TYPE corporate_ride_status_enum AS ENUM ('SOLICITADA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA');
      CREATE TABLE corporate_rides (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id        UUID NOT NULL,
        empresa_id       UUID NOT NULL,
        funcionario_id   UUID NOT NULL,
        data             TIMESTAMP NOT NULL,
        origem           VARCHAR(200) NOT NULL,
        destino          VARCHAR(200) NOT NULL,
        categoria        VARCHAR(60),
        valor            DECIMAL(10,2) NOT NULL DEFAULT 0,
        centro_custo_id  UUID,
        status           corporate_ride_status_enum NOT NULL DEFAULT 'SOLICITADA',
        created_at       TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_rides_tenant_id ON corporate_rides (tenant_id);
      CREATE INDEX IDX_corporate_rides_empresa_id ON corporate_rides (empresa_id);

      CREATE TYPE corporate_invoice_closing_enum AS ENUM ('MENSAL', 'QUINZENAL', 'SEMANAL');
      CREATE TYPE corporate_invoice_status_enum AS ENUM ('ABERTA', 'EMITIDA', 'PAGA', 'ATRASADA', 'CANCELADA');
      CREATE TABLE corporate_invoices (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NOT NULL,
        empresa_id        UUID NOT NULL,
        numero            VARCHAR(40) NOT NULL UNIQUE,
        periodo_inicio    DATE NOT NULL,
        periodo_fim       DATE NOT NULL,
        tipo_fechamento   corporate_invoice_closing_enum NOT NULL DEFAULT 'MENSAL',
        valor             DECIMAL(12,2) NOT NULL DEFAULT 0,
        status            corporate_invoice_status_enum NOT NULL DEFAULT 'ABERTA',
        created_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corporate_invoices_tenant_id ON corporate_invoices (tenant_id);
      CREATE INDEX IDX_corporate_invoices_empresa_id ON corporate_invoices (empresa_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS corporate_invoices;
      DROP TYPE IF EXISTS corporate_invoice_status_enum;
      DROP TYPE IF EXISTS corporate_invoice_closing_enum;
      DROP TABLE IF EXISTS corporate_rides;
      DROP TYPE IF EXISTS corporate_ride_status_enum;
      DROP TABLE IF EXISTS corporate_ride_requests;
      DROP TYPE IF EXISTS corporate_request_status_enum;
      DROP TYPE IF EXISTS corporate_request_type_enum;
      DROP TABLE IF EXISTS corporate_usage_rules;
      DROP TABLE IF EXISTS corporate_employees;
      DROP TABLE IF EXISTS corporate_cost_centers;
      DROP TYPE IF EXISTS corporate_status_item_enum;
      DROP TABLE IF EXISTS corporate_contracts;
      DROP TYPE IF EXISTS corporate_contracts_status_enum;
      DROP TABLE IF EXISTS corporate_companies;
      DROP TYPE IF EXISTS corporate_companies_forma_pagamento_enum;
      DROP TYPE IF EXISTS corporate_companies_status_enum;
    `);
  }
}
