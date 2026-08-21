import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Idiomas (app mobile) — catálogo de idiomas da plataforma
// (app_languages, gerido no Painel Master) + preferência individual por
// usuário (users.preferred_language, BR-LANG-001). Seed inicial só com os 3
// idiomas que o app já tem dicionário de UI embarcado (mobile/src/core/
// localization/translations) — o Painel Master pode cadastrar mais a
// qualquer momento; um idioma sem dicionário ainda cai no fallback pt-BR
// automaticamente (i18n.ts.translate()), nunca quebra a tela.
export class CreateAppLanguages1700000078000 implements MigrationInterface {
  name = 'CreateAppLanguages1700000078000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users ADD COLUMN preferred_language VARCHAR NOT NULL DEFAULT 'pt-BR';

      CREATE TABLE app_languages (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        codigo      VARCHAR NOT NULL UNIQUE,
        nome        VARCHAR NOT NULL,
        bandeira    VARCHAR NOT NULL,
        ativo       BOOLEAN NOT NULL DEFAULT true,
        ordem       INTEGER NOT NULL DEFAULT 0,
        padrao      BOOLEAN NOT NULL DEFAULT false,
        created_at  TIMESTAMP NOT NULL DEFAULT now(),
        updated_at  TIMESTAMP NOT NULL DEFAULT now()
      );

      INSERT INTO app_languages (codigo, nome, bandeira, ativo, ordem, padrao) VALUES
        ('pt-BR', 'Português (Brasil)', '🇧🇷', true, 0, true),
        ('en-US', 'English (US)',       '🇺🇸', true, 1, false),
        ('es-ES', 'Español',            '🇪🇸', true, 2, false);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS app_languages;
      ALTER TABLE users DROP COLUMN IF EXISTS preferred_language;
    `);
  }
}
