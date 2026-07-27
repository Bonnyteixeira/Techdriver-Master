import { MigrationInterface, QueryRunner } from 'typeorm';

// Fecha os últimos pontos mock do módulo Motoristas: catálogo de tipos de
// documento por tenant, remodela `driver_documents` (existia desde a migration
// inicial com um enum fixo de 8 tipos, nunca consumido por nenhum service —
// confirmado por grep antes de alterar) pra referenciar o catálogo dinâmico,
// disciplina (advertência/suspensão/bloqueio) e categorias habilitadas por
// motorista (coluna jsonb, mesmo padrão de Tenant.enabledModules). `metadata`
// em audit_logs é reaproveitado como histórico de atividades (Tela 09).
export class CreateDriverManagementTables1700000034000 implements MigrationInterface {
  name = 'CreateDriverManagementTables1700000034000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE driver_document_types (
        id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id                 UUID NOT NULL,
        nome                      VARCHAR(255) NOT NULL,
        descricao                 VARCHAR(500),
        tipo_arquivo              VARCHAR(100) NOT NULL DEFAULT 'PDF, JPG, PNG',
        quantidade_arquivos       INT NOT NULL DEFAULT 1,
        tamanho_maximo_mb         INT NOT NULL DEFAULT 5,
        ordem                     INT NOT NULL DEFAULT 0,
        obrigatorio               BOOLEAN NOT NULL DEFAULT true,
        exigir_frente_verso       BOOLEAN NOT NULL DEFAULT false,
        permitir_reenvio          BOOLEAN NOT NULL DEFAULT true,
        exigir_aprovacao_manual   BOOLEAN NOT NULL DEFAULT true,
        controlar_vencimento      BOOLEAN NOT NULL DEFAULT false,
        ativo                     BOOLEAN NOT NULL DEFAULT true,
        created_at                TIMESTAMP NOT NULL DEFAULT now(),
        updated_at                TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_driver_document_types_tenant_id ON driver_document_types (tenant_id);

      -- driver_documents: shape antigo (driver_id/document_type enum/file_url/status
      -- REJEITADO) nunca teve nenhum service lendo/escrevendo — remodelado, não migrado.
      ALTER TABLE driver_documents RENAME COLUMN driver_id TO motorista_id;
      ALTER TABLE driver_documents ADD COLUMN tenant_id UUID;
      UPDATE driver_documents d SET tenant_id = m.tenant_id FROM motoristas m WHERE m.id = d.motorista_id;
      ALTER TABLE driver_documents ALTER COLUMN tenant_id SET NOT NULL;

      ALTER TABLE driver_documents ADD COLUMN tipo_documento_id UUID;
      ALTER TABLE driver_documents DROP COLUMN document_type;
      DROP TYPE IF EXISTS driver_documents_document_type_enum;
      DELETE FROM driver_documents WHERE tipo_documento_id IS NULL;
      ALTER TABLE driver_documents ALTER COLUMN tipo_documento_id SET NOT NULL;
      ALTER TABLE driver_documents ADD CONSTRAINT FK_driver_documents_tipo_documento
        FOREIGN KEY (tipo_documento_id) REFERENCES driver_document_types(id) ON DELETE RESTRICT;

      ALTER TABLE driver_documents RENAME COLUMN file_url TO arquivo_nome;
      ALTER TABLE driver_documents ALTER COLUMN arquivo_nome DROP NOT NULL;
      ALTER TABLE driver_documents ADD COLUMN arquivo_base64 TEXT;
      ALTER TABLE driver_documents ADD COLUMN motivo_reprovacao VARCHAR(500);

      ALTER TABLE driver_documents DROP COLUMN status;
      DROP TYPE IF EXISTS driver_documents_status_enum;
      CREATE TYPE driver_documents_status_enum AS ENUM ('PENDENTE','APROVADO','REPROVADO');
      ALTER TABLE driver_documents ADD COLUMN status driver_documents_status_enum NOT NULL DEFAULT 'PENDENTE';

      CREATE INDEX IDX_driver_documents_tenant_id ON driver_documents (tenant_id);
      CREATE INDEX IDX_driver_documents_status ON driver_documents (status);

      CREATE TYPE driver_disciplinary_actions_tipo_enum AS ENUM ('ADVERTENCIA','SUSPENSAO','BLOQUEIO_PERMANENTE');
      CREATE TABLE driver_disciplinary_actions (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        motorista_id  UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        tipo          driver_disciplinary_actions_tipo_enum NOT NULL,
        motivo        VARCHAR(500) NOT NULL,
        observacoes   VARCHAR(1000),
        data_inicial  TIMESTAMP NOT NULL DEFAULT now(),
        data_final    TIMESTAMP,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_driver_disciplinary_actions_tenant_id ON driver_disciplinary_actions (tenant_id);
      CREATE INDEX IDX_driver_disciplinary_actions_motorista_id ON driver_disciplinary_actions (motorista_id);

      ALTER TABLE motoristas ADD COLUMN enabled_categories JSONB;

      ALTER TABLE audit_logs ADD COLUMN metadata JSONB;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE audit_logs DROP COLUMN IF EXISTS metadata;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS enabled_categories;
      DROP TABLE IF EXISTS driver_disciplinary_actions;
      DROP TYPE IF EXISTS driver_disciplinary_actions_tipo_enum;

      ALTER TABLE driver_documents DROP CONSTRAINT IF EXISTS FK_driver_documents_tipo_documento;
      ALTER TABLE driver_documents DROP COLUMN IF EXISTS tipo_documento_id;
      ALTER TABLE driver_documents DROP COLUMN IF EXISTS tenant_id;
      ALTER TABLE driver_documents DROP COLUMN IF EXISTS arquivo_base64;
      ALTER TABLE driver_documents DROP COLUMN IF EXISTS motivo_reprovacao;
      ALTER TABLE driver_documents RENAME COLUMN arquivo_nome TO file_url;
      ALTER TABLE driver_documents ALTER COLUMN file_url SET NOT NULL;

      ALTER TABLE driver_documents DROP COLUMN IF EXISTS status;
      DROP TYPE IF EXISTS driver_documents_status_enum;
      CREATE TYPE driver_documents_status_enum AS ENUM ('PENDENTE','APROVADO','REJEITADO');
      ALTER TABLE driver_documents ADD COLUMN status driver_documents_status_enum NOT NULL DEFAULT 'PENDENTE';

      CREATE TYPE driver_documents_document_type_enum AS ENUM ('CNH','RG','CPF','CRLV','COMPROVANTE_RESIDENCIA');
      ALTER TABLE driver_documents ADD COLUMN document_type driver_documents_document_type_enum NOT NULL DEFAULT 'CNH';
      ALTER TABLE driver_documents ALTER COLUMN document_type DROP DEFAULT;

      ALTER TABLE driver_documents RENAME COLUMN motorista_id TO driver_id;

      DROP TABLE IF EXISTS driver_document_types;
    `);
  }
}
