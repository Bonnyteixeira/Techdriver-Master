import { MigrationInterface, QueryRunner } from 'typeorm';

// Licenças, Autorizações, Assinaturas, Documentos Jurídicos, Procurações e Termos &
// Políticas — sub-telas do módulo Jurídico & Contratos que ainda eram localStorage.
// Uma única tabela genérica (campos específicos de cada `tipo` em `metadata` jsonb),
// substituindo o protótipo local. "Contratos" continua em backend/src/contracts.
export class CreateJuridicoDocumentosTable1700000033000 implements MigrationInterface {
  name = 'CreateJuridicoDocumentosTable1700000033000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE juridico_documentos_tipo_enum AS ENUM ('LICENCA','AUTORIZACAO','ASSINATURA','DOCUMENTO','PROCURACAO','TERMO');

      CREATE TABLE juridico_documentos (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id       UUID NOT NULL,
        tipo            juridico_documentos_tipo_enum NOT NULL,
        titulo          VARCHAR(255) NOT NULL,
        status          VARCHAR(50),
        ativo           BOOLEAN NOT NULL DEFAULT true,
        arquivo_base64  TEXT,
        arquivo_nome    VARCHAR(255),
        metadata        JSONB,
        created_at      TIMESTAMP NOT NULL DEFAULT now(),
        updated_at      TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_juridico_documentos_tenant_id ON juridico_documentos (tenant_id);
      CREATE INDEX IDX_juridico_documentos_tipo ON juridico_documentos (tipo);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS juridico_documentos;
      DROP TYPE IF EXISTS juridico_documentos_tipo_enum;
    `);
  }
}
