import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Site Institucional (Painel Master) — conteúdo editável do site
// público, histórico de publicações, biblioteca de mídia e leads dos
// formulários. Tabelas da Matriz, sem tenant_id (o site é um só para a rede,
// mesma decisão de app_versions) — por isso fora das policies de RLS por
// tenant; o acesso é fechado na aplicação (MASTER_ROLES) e a leitura pública
// só expõe o conteúdo PUBLICADO. Redes sociais e contatos NÃO têm tabela
// aqui: o site lê company_social_links / company_profile (linha da Matriz),
// a mesma fonte da tela "Sobre" do app.
export class CreateSiteInstitucional1700000186000 implements MigrationInterface {
  name = 'CreateSiteInstitucional1700000186000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "site_content" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "chave" character varying(80) NOT NULL,
        "rascunho" jsonb NULL,
        "publicado" jsonb NULL,
        "rascunho_atualizado_em" TIMESTAMP NULL,
        "rascunho_atualizado_por" character varying(200) NULL,
        "publicado_em" TIMESTAMP NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_site_content" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_site_content_chave" UNIQUE ("chave")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "site_content_versions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "numero" SERIAL NOT NULL,
        "conteudo" jsonb NOT NULL,
        "chaves" text[] NOT NULL DEFAULT '{}',
        "autor_id" uuid NULL,
        "autor_nome" character varying(200) NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_site_content_versions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_site_content_versions_numero" UNIQUE ("numero")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "site_media" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "nome" character varying(200) NOT NULL,
        "mime" character varying(50) NOT NULL,
        "tamanho" integer NOT NULL,
        "url" text NOT NULL,
        "storage_key" text NULL,
        "provider" character varying(10) NOT NULL,
        "enviado_por" character varying(200) NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_site_media" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_site_media_mime" CHECK ("mime" IN ('image/jpeg', 'image/png', 'image/webp')),
        CONSTRAINT "CHK_site_media_provider" CHECK ("provider" IN ('local', 's3'))
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "site_leads" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tipo" character varying(20) NOT NULL,
        "nome" character varying(150) NOT NULL,
        "email" character varying(200) NULL,
        "telefone" character varying(30) NULL,
        "cidade" character varying(120) NULL,
        "estado" character varying(2) NULL,
        "interesse" character varying(120) NULL,
        "cidade_interesse" character varying(120) NULL,
        "estado_interesse" character varying(2) NULL,
        "mensagem" text NULL,
        "dados" jsonb NULL,
        "pagina" character varying(60) NULL,
        "status" character varying(20) NOT NULL DEFAULT 'NOVO',
        "lido" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_site_leads" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_site_leads_tipo" CHECK ("tipo" IN ('CONTATO', 'FRANQUIA')),
        CONSTRAINT "CHK_site_leads_status" CHECK ("status" IN ('NOVO', 'EM_CONTATO', 'CONVERTIDO', 'ARQUIVADO'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_site_leads_status_created" ON "site_leads" ("status", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_site_leads_status_created"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "site_leads"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "site_media"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "site_content_versions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "site_content"`);
  }
}
