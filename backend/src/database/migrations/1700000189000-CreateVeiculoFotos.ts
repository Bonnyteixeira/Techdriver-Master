import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  Veículos — fotos adicionais (traseira, laterais, interna). Antes o formulário
//  guardava essas fotos só no localStorage do navegador: nunca chegavam ao
//  servidor nem apareciam em outro computador. Uma linha por posição (UNIQUE
//  veiculo_id+tipo). As posições vêm da configuração da plataforma
//  (veiculos/fotos-posicoes.config.ts): o banco valida só o FORMATO do código,
//  para mudar a quantidade de fotos sem migration. Tabela por tenant, com RLS
//  desde o nascimento (mesmo helper da Fase C).
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'veiculo_fotos' }];

export class CreateVeiculoFotos1700000189000 implements MigrationInterface {
  name = 'CreateVeiculoFotos1700000189000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "veiculo_fotos" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "veiculo_id" uuid NOT NULL,
        "tipo" varchar(20) NOT NULL,
        "nome" varchar(200) NOT NULL,
        "mime" varchar(20) NOT NULL,
        "tamanho" integer NOT NULL,
        "url" text NOT NULL,
        "storage_key" text NULL,
        "provider" varchar(10) NOT NULL,
        "enviado_por" uuid NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_veiculo_fotos" PRIMARY KEY ("id"),
        CONSTRAINT "FK_veiculo_fotos_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_veiculo_fotos_veiculo" FOREIGN KEY ("veiculo_id") REFERENCES "veiculos"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_veiculo_fotos_tipo" CHECK ("tipo" ~ '^[A-Z][A-Z0-9_]{1,19}$'),
        CONSTRAINT "CHK_veiculo_fotos_mime" CHECK ("mime" IN ('image/jpeg', 'image/png', 'image/webp')),
        CONSTRAINT "CHK_veiculo_fotos_provider" CHECK ("provider" IN ('local', 's3'))
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_veiculo_fotos_veiculo_tipo" ON "veiculo_fotos" ("veiculo_id", "tipo")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_veiculo_fotos_tenant" ON "veiculo_fotos" ("tenant_id")`);
    await aplicarPoliticas(qr, POLITICAS);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "veiculo_fotos"`);
  }
}
