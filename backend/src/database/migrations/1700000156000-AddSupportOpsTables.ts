import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Final Enterprise — Central de Suporte (2026-09): migra SLA, overlay de
// Equipes, Base de Conhecimento e FAQ interna de localStorage pra backend
// real. Segue exatamente o padrão de isolamento já usado em complaint_categories
// / lost_item_categories (tenant_id nulo = registro de rede inteira, só editável
// por papel Matriz via assertTenantAccess).
export class AddSupportOpsTables1700000156000 implements MigrationInterface {
  name = 'AddSupportOpsTables1700000156000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "support_sla_configs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid,
        "categoria" varchar(20) NOT NULL,
        "tempo_resposta_horas" integer NOT NULL,
        "tempo_resolucao_horas" integer NOT NULL,
        "ativo" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "pk_support_sla_configs" PRIMARY KEY ("id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_support_sla_configs_tenant_categoria"
        ON "support_sla_configs" ("categoria", (COALESCE("tenant_id"::text, '')));
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS "support_team_members" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "funcionario_id" uuid NOT NULL,
        "area" varchar(20) NOT NULL,
        "disponivel" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "pk_support_team_members" PRIMARY KEY ("id"),
        CONSTRAINT "uq_support_team_members_funcionario" UNIQUE ("funcionario_id")
      );
      CREATE INDEX IF NOT EXISTS "idx_support_team_members_tenant" ON "support_team_members" ("tenant_id");
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS "support_knowledge_articles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid,
        "titulo" varchar NOT NULL,
        "categoria" varchar(20) NOT NULL,
        "conteudo" text NOT NULL,
        "tags" jsonb NOT NULL DEFAULT '[]',
        "status" varchar(20) NOT NULL DEFAULT 'RASCUNHO',
        "autor" varchar,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "pk_support_knowledge_articles" PRIMARY KEY ("id")
      );
      CREATE INDEX IF NOT EXISTS "idx_support_knowledge_articles_tenant" ON "support_knowledge_articles" ("tenant_id");
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS "support_faq_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid,
        "pergunta" text NOT NULL,
        "resposta" text NOT NULL,
        "categoria" varchar(20) NOT NULL,
        "ordem" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "pk_support_faq_items" PRIMARY KEY ("id")
      );
      CREATE INDEX IF NOT EXISTS "idx_support_faq_items_tenant" ON "support_faq_items" ("tenant_id");
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS "support_faq_items";`);
    await qr.query(`DROP TABLE IF EXISTS "support_knowledge_articles";`);
    await qr.query(`DROP TABLE IF EXISTS "support_team_members";`);
    await qr.query(`DROP TABLE IF EXISTS "support_sla_configs";`);
  }
}
