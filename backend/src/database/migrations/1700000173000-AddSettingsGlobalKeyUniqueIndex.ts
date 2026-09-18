import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Plataforma & Integrações) — achado CRÍTICO
// real de concorrência: `IDX_settings_tenant_key` é um UNIQUE btree comum em
// (tenant_id, key). Postgres NUNCA considera dois NULLs iguais numa unique
// index comum — então para configuração GLOBAL da plataforma (tenant_id IS
// NULL: GOOGLE_MAPS_API_KEY, credenciais de WhatsApp/IA/Gateway/White Label
// em Plataforma & Integrações) essa unique nunca entra em ação. Reproduzido
// ao vivo: 8 PUT /settings concorrentes pra uma chave global nova (mesmo
// corpo) devolveram 8x 200 — e criaram 6 linhas duplicadas pra mesma chave.
// `SettingsService.findAll()`/`findOwn()` fazem `Object.fromEntries(rows)`,
// então com linhas duplicadas qual valor "vence" passa a depender da ordem
// de retorno do SELECT (não da escrita mais recente) — um Painel Master pode
// passar a ler a versão ERRADA/antiga de uma credencial de produção sem
// nenhum erro visível. Índice parcial fecha exatamente o buraco que o UNIQUE
// comum deixa passar, sem alterar o índice já existente (que já cobre
// corretamente o caso tenant_id não-nulo).
export class AddSettingsGlobalKeyUniqueIndex1700000173000 implements MigrationInterface {
  name = 'AddSettingsGlobalKeyUniqueIndex1700000173000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Antes de criar a unique, remove duplicatas remanescentes (linha mais
    // recente por chave global vence — mesma regra que passará a valer em
    // upsertMany() após o fix).
    await queryRunner.query(`
      DELETE FROM settings s
      USING settings s2
      WHERE s.tenant_id IS NULL AND s2.tenant_id IS NULL
        AND s.key = s2.key
        AND s.id <> s2.id
        AND (s.updated_at, s.id) < (s2.updated_at, s2.id)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_global_key ON settings (key) WHERE tenant_id IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_settings_global_key`);
  }
}
