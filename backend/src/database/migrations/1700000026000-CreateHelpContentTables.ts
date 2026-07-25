import { MigrationInterface, QueryRunner } from 'typeorm';

// TGHS — TechDriver Global Help System. Conteúdo corporativo global (sem
// tenant_id — não é escopado por franquia), administrado só pela Matriz via
// Plataforma & Integrações → Central de Ajuda Global. help_content_versions
// guarda o histórico de alterações (usuário, data/hora, conteúdo
// anterior/novo); exclusão de um HelpContent é sempre lógica (status),
// nunca DELETE físico.
export class CreateHelpContentTables1700000026000 implements MigrationInterface {
  name = 'CreateHelpContentTables1700000026000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE help_contents_status_enum AS ENUM ('ATIVO','INATIVO');

      CREATE TABLE help_contents (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        codigo         VARCHAR(120) NOT NULL UNIQUE,
        modulo         VARCHAR(160) NOT NULL,
        subpagina      VARCHAR(160),
        campo          VARCHAR(160),
        titulo         VARCHAR(200) NOT NULL,
        descricao      TEXT NOT NULL,
        exemplo        TEXT,
        impacto        TEXT,
        boas_praticas  TEXT,
        observacoes    TEXT,
        status         help_contents_status_enum NOT NULL DEFAULT 'ATIVO',
        created_at     TIMESTAMP NOT NULL DEFAULT now(),
        updated_at     TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_help_contents_modulo ON help_contents (modulo);
      CREATE INDEX IDX_help_contents_status ON help_contents (status);

      CREATE TABLE help_content_versions (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        help_content_id    UUID NOT NULL,
        user_id            UUID,
        conteudo_anterior  JSONB NOT NULL,
        conteudo_novo      JSONB NOT NULL,
        created_at         TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_help_content_versions_help_content_id ON help_content_versions (help_content_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS help_content_versions;
      DROP TABLE IF EXISTS help_contents;
      DROP TYPE IF EXISTS help_contents_status_enum;
    `);
  }
}
