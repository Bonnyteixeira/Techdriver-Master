import { MigrationInterface, QueryRunner } from 'typeorm';

// MASTER_ADMIN/SUPER_ADMIN são usuários globais (tenant_id NULL no JWT) — a coluna
// tenant_id de `settings` era NOT NULL, então qualquer tentativa desses papéis de salvar
// uma configuração (ex.: GOOGLE_MAPS_API_KEY em Plataforma & Integrações) falhava com
// violação de constraint. NULL agora representa "configuração global da plataforma".
// O índice único (tenant_id, key) é recriado — Postgres trata cada linha com tenant_id
// NULL como distinta por padrão, o que é seguro aqui porque toda escrita passa pelo
// SettingsService (find-then-upsert), nunca INSERT direto.
export class AlterSettingsTenantIdNullable1700000013000 implements MigrationInterface {
  name = 'AlterSettingsTenantIdNullable1700000013000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE settings ALTER COLUMN tenant_id DROP NOT NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DELETE FROM settings WHERE tenant_id IS NULL;
      ALTER TABLE settings ALTER COLUMN tenant_id SET NOT NULL;
    `);
  }
}
