import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  Minha Marca (White Label) — imagens da marca (logo, ícone do app, splash)
//  enviadas pelo painel em vez de URL digitada. Tabela por tenant, com RLS
//  desde o nascimento (mesmo helper da Fase C): a operação só enxerga as
//  próprias imagens; a rota pública de imagem lê por id em contexto de rede
//  (como GET /branding/public/:slug).
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'brand_assets' }];

export class CreateBrandAssets1700000187000 implements MigrationInterface {
  name = 'CreateBrandAssets1700000187000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "brand_assets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "tipo" varchar(10) NOT NULL,
        "nome" varchar(200) NOT NULL,
        "mime" varchar(20) NOT NULL,
        "tamanho" integer NOT NULL,
        "url" text NOT NULL,
        "storage_key" text NULL,
        "provider" varchar(10) NOT NULL,
        "enviado_por" uuid NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_brand_assets" PRIMARY KEY ("id"),
        CONSTRAINT "FK_brand_assets_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_brand_assets_tipo" CHECK ("tipo" IN ('LOGO', 'ICONE', 'SPLASH')),
        CONSTRAINT "CHK_brand_assets_mime" CHECK ("mime" IN ('image/jpeg', 'image/png', 'image/webp')),
        CONSTRAINT "CHK_brand_assets_provider" CHECK ("provider" IN ('local', 's3'))
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_brand_assets_tenant" ON "brand_assets" ("tenant_id", "created_at")`);
    await aplicarPoliticas(qr, POLITICAS);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "brand_assets"`);
  }
}
