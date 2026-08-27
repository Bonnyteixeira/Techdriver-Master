import { MigrationInterface, QueryRunner } from 'typeorm';

// Decisão de produto: todo usuário novo (autocadastro) deve abrir o app pela
// primeira vez no tema Light, não Dark — mesmo padrão do DEFAULT_THEME em
// mobile/src/shared/theme/ThemeProvider.tsx. Só muda o DEFAULT da coluna
// (novos INSERTs); usuários já existentes mantêm o valor que já têm
// gravado, nunca são migrados à força pra Light.
export class ChangeDefaultPreferredThemeToLight1700000110000 implements MigrationInterface {
  name = 'ChangeDefaultPreferredThemeToLight1700000110000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "users" ALTER COLUMN "preferred_theme" SET DEFAULT 'light';`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "users" ALTER COLUMN "preferred_theme" SET DEFAULT 'dark';`);
  }
}
