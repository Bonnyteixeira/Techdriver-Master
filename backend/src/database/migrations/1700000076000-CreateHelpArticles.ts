import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Ajuda do Motorista (app mobile — FAQScreen) + administração em
// Painel Master → Central de Suporte → Central de Ajuda do Motorista. Todo o
// conteúdo (categorias/artigos/perguntas) é editorial, criado pela Matriz ou
// por uma franquia (tenant_id nulo = visível pra rede inteira, igual ao
// padrão já usado em notification_campaigns/dynamic_fares — franquia nunca
// vê conteúdo de outra franquia, só o próprio + o da rede). Favoritos e
// feedback (útil/não útil) são por motorista — tabelas próprias com unique
// (article_id, motorista_id) pra permitir trocar o voto sem duplicar linha.
// Views não tem tabela de log própria (seria uma linha por visualização sem
// uso real hoje) — help_articles.visualizacoes_count é incrementado a cada
// GET de detalhe, que já satisfaz "toda visualização é contabilizada".
export class CreateHelpArticles1700000076000 implements MigrationInterface {
  name = 'CreateHelpArticles1700000076000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE help_categories (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NULL,
        nome        VARCHAR NOT NULL,
        icone       VARCHAR NULL,
        ordem       INTEGER NOT NULL DEFAULT 0,
        ativo       BOOLEAN NOT NULL DEFAULT true,
        created_at  TIMESTAMP NOT NULL DEFAULT now(),
        updated_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_help_categories_tenant ON help_categories (tenant_id);

      CREATE TABLE help_articles (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id             UUID NULL,
        categoria_id          UUID NULL REFERENCES help_categories(id) ON DELETE SET NULL,
        titulo                VARCHAR NOT NULL,
        resumo                VARCHAR NULL,
        conteudo              TEXT NOT NULL,
        tags                  JSONB NOT NULL DEFAULT '[]',
        status                VARCHAR NOT NULL DEFAULT 'RASCUNHO',
        destaque              BOOLEAN NOT NULL DEFAULT false,
        ordem                 INTEGER NOT NULL DEFAULT 0,
        imagens               JSONB NOT NULL DEFAULT '[]',
        video_url             VARCHAR NULL,
        anexos                JSONB NOT NULL DEFAULT '[]',
        autor                 VARCHAR NULL,
        visualizacoes_count   INTEGER NOT NULL DEFAULT 0,
        util_count            INTEGER NOT NULL DEFAULT 0,
        nao_util_count        INTEGER NOT NULL DEFAULT 0,
        created_at            TIMESTAMP NOT NULL DEFAULT now(),
        updated_at            TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_help_articles_tenant ON help_articles (tenant_id);
      CREATE INDEX IDX_help_articles_categoria ON help_articles (categoria_id);
      CREATE INDEX IDX_help_articles_status ON help_articles (status);

      CREATE TABLE help_faq_items (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NULL,
        categoria_id  UUID NULL REFERENCES help_categories(id) ON DELETE SET NULL,
        pergunta      VARCHAR NOT NULL,
        resposta      TEXT NOT NULL,
        ordem         INTEGER NOT NULL DEFAULT 0,
        status        VARCHAR NOT NULL DEFAULT 'ATIVO',
        created_at    TIMESTAMP NOT NULL DEFAULT now(),
        updated_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_help_faq_items_tenant ON help_faq_items (tenant_id);

      CREATE TABLE help_article_favorites (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        article_id    UUID NOT NULL REFERENCES help_articles(id) ON DELETE CASCADE,
        motorista_id  UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        created_at    TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_help_article_favorites UNIQUE (article_id, motorista_id)
      );
      CREATE INDEX IDX_help_article_favorites_motorista ON help_article_favorites (motorista_id);

      CREATE TABLE help_article_feedback (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        article_id    UUID NOT NULL REFERENCES help_articles(id) ON DELETE CASCADE,
        motorista_id  UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        util          BOOLEAN NOT NULL,
        created_at    TIMESTAMP NOT NULL DEFAULT now(),
        updated_at    TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT UQ_help_article_feedback UNIQUE (article_id, motorista_id)
      );
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS help_article_feedback;
      DROP TABLE IF EXISTS help_article_favorites;
      DROP TABLE IF EXISTS help_faq_items;
      DROP TABLE IF EXISTS help_articles;
      DROP TABLE IF EXISTS help_categories;
    `);
  }
}
