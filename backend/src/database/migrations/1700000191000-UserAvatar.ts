import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  Foto de perfil do usuário logado (card do cabeçalho do painel). Colunas na
//  própria `users` — uma foto por usuário, sem histórico. Mesmos tipos/provider
//  aceitos pelas demais imagens (veiculo_fotos, brand_assets).
// ─────────────────────────────────────────────────────────────────────────────
export class UserAvatar1700000191000 implements MigrationInterface {
  name = 'UserAvatar1700000191000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "avatar_url" text NULL,
        ADD COLUMN IF NOT EXISTS "avatar_mime" varchar(20) NULL,
        ADD COLUMN IF NOT EXISTS "avatar_provider" varchar(10) NULL,
        ADD COLUMN IF NOT EXISTS "avatar_storage_key" text NULL,
        ADD COLUMN IF NOT EXISTS "avatar_atualizado_em" TIMESTAMP NULL
    `);
    await qr.query(`
      ALTER TABLE "users"
        ADD CONSTRAINT "CHK_users_avatar_mime" CHECK ("avatar_mime" IS NULL OR "avatar_mime" IN ('image/jpeg', 'image/png', 'image/webp')),
        ADD CONSTRAINT "CHK_users_avatar_provider" CHECK ("avatar_provider" IS NULL OR "avatar_provider" IN ('local', 's3'))
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_avatar_provider", DROP CONSTRAINT IF EXISTS "CHK_users_avatar_mime"`);
    await qr.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "avatar_atualizado_em",
        DROP COLUMN IF EXISTS "avatar_storage_key",
        DROP COLUMN IF EXISTS "avatar_provider",
        DROP COLUMN IF EXISTS "avatar_mime",
        DROP COLUMN IF EXISTS "avatar_url"
    `);
  }
}
