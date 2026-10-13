import { MigrationInterface, QueryRunner } from 'typeorm';

// Minha Marca (White Label): opção de aplicar a marca do cliente (logo, nome e
// cores) também ao Painel quando um usuário da operação entra. Desligada por
// padrão — nada muda para operações existentes até a opção ser ativada.
export class TenantPainelUsaMarca1700000188000 implements MigrationInterface {
  name = 'TenantPainelUsaMarca1700000188000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "painel_usa_marca" boolean NOT NULL DEFAULT false`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "tenants" DROP COLUMN IF EXISTS "painel_usa_marca"`);
  }
}
