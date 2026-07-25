import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Contabilidade — último domínio 100% mock do roadmap (Fase 3). 5 tabelas
// independentes: accounting_firms (escritórios contábeis — tenant_id NULL = da
// própria Matriz; um escritório real que atende N franquias vira N linhas, uma por
// franquia, cada uma com seu próprio possuiAcesso/login, decisão do usuário — nunca
// uma linha tentando servir vários tenants), accounting_users (equipe de um
// escritório, sem login próprio), accounting_documents (arquivo como data URL
// base64, sem object storage real em lugar nenhum do backend), fiscal_obligations
// (DAS/FGTS/INSS/Simples Nacional etc) e payroll_entries (lançamento de folha de
// pagamento por funcionário/competência — pedido explícito do usuário de ter um
// formulário completo, não só a listagem de funcionários do RH).
export class CreateAccountingTables1700000030000 implements MigrationInterface {
  name = 'CreateAccountingTables1700000030000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE accounting_firms_status_enum AS ENUM ('ATIVO','INATIVO');
      CREATE TYPE accounting_firms_status_acesso_enum AS ENUM ('CONVITE_ENVIADO','AGUARDANDO_PRIMEIRO_ACESSO','ATIVO','BLOQUEADO','INATIVO');

      CREATE TABLE accounting_firms (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID,
        user_id                UUID,

        razao_social           VARCHAR(200) NOT NULL,
        nome_fantasia          VARCHAR(200) NOT NULL,
        cnpj                   VARCHAR(20) NOT NULL,
        inscricao_estadual     VARCHAR(40),
        inscricao_municipal    VARCHAR(40),
        data_fundacao          DATE,

        telefone_comercial     VARCHAR(20) NOT NULL,
        whatsapp               VARCHAR(20) NOT NULL,
        email_principal        VARCHAR(200) NOT NULL,

        cep                    VARCHAR(10),
        logradouro             VARCHAR(200) NOT NULL,
        numero                 VARCHAR(20) NOT NULL,
        complemento            VARCHAR(100),
        bairro                 VARCHAR(120) NOT NULL,
        cidade                 VARCHAR(120) NOT NULL,
        estado                 VARCHAR(2) NOT NULL,

        responsavel_nome       VARCHAR(160) NOT NULL,
        responsavel_cpf        VARCHAR(20) NOT NULL,
        responsavel_crc        VARCHAR(20) NOT NULL,
        responsavel_telefone   VARCHAR(20) NOT NULL,
        responsavel_whatsapp   VARCHAR(20) NOT NULL,
        responsavel_email      VARCHAR(200) NOT NULL,

        possui_acesso          BOOLEAN NOT NULL DEFAULT false,
        email_acesso           VARCHAR(200),
        login                  VARCHAR(80),
        perfil_acesso          VARCHAR(40),
        status_acesso          accounting_firms_status_acesso_enum NOT NULL DEFAULT 'INATIVO',

        permissoes             JSONB NOT NULL DEFAULT '{}',
        status                 accounting_firms_status_enum NOT NULL DEFAULT 'ATIVO',

        created_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_accounting_firms_tenant_id ON accounting_firms (tenant_id);
      CREATE INDEX IDX_accounting_firms_user_id ON accounting_firms (user_id);

      CREATE TYPE accounting_users_status_enum AS ENUM ('ATIVO','INATIVO');
      CREATE TABLE accounting_users (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID,
        escritorio_id UUID NOT NULL,
        nome          VARCHAR(160) NOT NULL,
        cargo         VARCHAR(120),
        email         VARCHAR(200) NOT NULL,
        telefone      VARCHAR(20),
        status        accounting_users_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_accounting_users_tenant_id ON accounting_users (tenant_id);
      CREATE INDEX IDX_accounting_users_escritorio_id ON accounting_users (escritorio_id);

      CREATE TYPE accounting_documents_status_enum AS ENUM ('PENDENTE','ENVIADO','PROCESSADO');
      CREATE TABLE accounting_documents (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID,
        nome          VARCHAR(200) NOT NULL,
        categoria     VARCHAR(80) NOT NULL,
        arquivo       TEXT NOT NULL,
        tipo_arquivo  VARCHAR(20) NOT NULL,
        tamanho_bytes BIGINT NOT NULL,
        autor         VARCHAR(160) NOT NULL,
        franquia_nome VARCHAR(160) NOT NULL,
        status        accounting_documents_status_enum NOT NULL DEFAULT 'ENVIADO',
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_accounting_documents_tenant_id ON accounting_documents (tenant_id);

      CREATE TYPE fiscal_obligations_status_enum AS ENUM ('PENDENTE','PAGA','ATRASADA');
      CREATE TABLE fiscal_obligations (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id    UUID,
        nome         VARCHAR(80) NOT NULL,
        competencia  VARCHAR(10) NOT NULL,
        vencimento   DATE NOT NULL,
        status       fiscal_obligations_status_enum NOT NULL DEFAULT 'PENDENTE',
        responsavel  VARCHAR(160),
        created_at   TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_fiscal_obligations_tenant_id ON fiscal_obligations (tenant_id);

      CREATE TYPE payroll_entries_status_enum AS ENUM ('PENDENTE','PROCESSADA','PAGA');
      CREATE TABLE payroll_entries (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id          UUID,
        funcionario_id     UUID NOT NULL,
        competencia        VARCHAR(10) NOT NULL,
        salario_base       DECIMAL(12,2) NOT NULL,
        desconto_inss      DECIMAL(12,2) NOT NULL DEFAULT 0,
        desconto_irrf      DECIMAL(12,2) NOT NULL DEFAULT 0,
        outros_descontos   DECIMAL(12,2) NOT NULL DEFAULT 0,
        vale_transporte    DECIMAL(12,2) NOT NULL DEFAULT 0,
        vale_refeicao      DECIMAL(12,2) NOT NULL DEFAULT 0,
        outros_beneficios  DECIMAL(12,2) NOT NULL DEFAULT 0,
        valor_liquido      DECIMAL(12,2) NOT NULL,
        status             payroll_entries_status_enum NOT NULL DEFAULT 'PENDENTE',
        data_pagamento     DATE,
        observacoes        TEXT,
        created_at         TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_payroll_entries_tenant_id ON payroll_entries (tenant_id);
      CREATE INDEX IDX_payroll_entries_funcionario_id ON payroll_entries (funcionario_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS payroll_entries;
      DROP TYPE IF EXISTS payroll_entries_status_enum;
      DROP TABLE IF EXISTS fiscal_obligations;
      DROP TYPE IF EXISTS fiscal_obligations_status_enum;
      DROP TABLE IF EXISTS accounting_documents;
      DROP TYPE IF EXISTS accounting_documents_status_enum;
      DROP TABLE IF EXISTS accounting_users;
      DROP TYPE IF EXISTS accounting_users_status_enum;
      DROP TABLE IF EXISTS accounting_firms;
      DROP TYPE IF EXISTS accounting_firms_status_acesso_enum;
      DROP TYPE IF EXISTS accounting_firms_status_enum;
    `);
  }
}
