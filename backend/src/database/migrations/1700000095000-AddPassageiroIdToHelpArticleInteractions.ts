import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Ajuda passa a ser reaproveitada também pelo app passageiro
// (mobile/src/modules/shared/faq) — o conteúdo (categorias/artigos/FAQ) já é
// tenant-wide, sem coluna de audiência, mas as duas tabelas de INTERAÇÃO
// (favoritos/feedback) tinham `motorista_id` NOT NULL, hardcoded pro
// motorista. Mesma tabela passa a guardar os dois tipos de ator: `motorista_id`
// vira nullable e ganha a coluna irmã `passageiro_id` (nullable também) — uma
// linha nunca tem as duas preenchidas, sempre exatamente uma.
export class AddPassageiroIdToHelpArticleInteractions1700000095000 implements MigrationInterface {
  name = 'AddPassageiroIdToHelpArticleInteractions1700000095000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE help_article_favorites ALTER COLUMN motorista_id DROP NOT NULL;
      ALTER TABLE help_article_favorites ADD COLUMN passageiro_id uuid;
      ALTER TABLE help_article_feedback ALTER COLUMN motorista_id DROP NOT NULL;
      ALTER TABLE help_article_feedback ADD COLUMN passageiro_id uuid;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE help_article_feedback DROP COLUMN IF EXISTS passageiro_id;
      ALTER TABLE help_article_feedback ALTER COLUMN motorista_id SET NOT NULL;
      ALTER TABLE help_article_favorites DROP COLUMN IF EXISTS passageiro_id;
      ALTER TABLE help_article_favorites ALTER COLUMN motorista_id SET NOT NULL;
    `);
  }
}
