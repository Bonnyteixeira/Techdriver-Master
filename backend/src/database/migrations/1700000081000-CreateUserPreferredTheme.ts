import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Aparência (app mobile) — preferência individual de tema por
// usuário (users.preferred_theme, BR-THEME-001/005). Não existe uma tabela de
// catálogo (como app_languages) porque os temas não são administráveis pelo
// Painel Master: são definidos no próprio Theme Engine do app
// (mobile/src/shared/theme/themes/{light,dark,gold}.ts) — o valor persistido
// aqui é só o `ThemeMode` ('light'|'dark'|'gold') escolhido.
export class CreateUserPreferredTheme1700000081000 implements MigrationInterface {
  name = 'CreateUserPreferredTheme1700000081000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users ADD COLUMN preferred_theme VARCHAR NOT NULL DEFAULT 'dark';
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users DROP COLUMN IF EXISTS preferred_theme;
    `);
  }
}
