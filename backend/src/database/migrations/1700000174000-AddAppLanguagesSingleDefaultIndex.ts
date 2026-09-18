import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Plataforma & Integrações — Idiomas) —
// achado real de concorrência: LanguagesService.update() fazia "zera todos
// os padrao=true" + "seta este idioma como padrao" em 2 UPDATEs separados,
// sem nenhuma trava. Reproduzido ao vivo: 2 PATCH concorrentes marcando
// idiomas DIFERENTES como padrão terminaram com AMBOS padrao=true —
// quebrando o invariante "só um idioma padrão por vez" que
// AppLanguage.padrao já documentava mas nunca garantia de fato.
// Índice único parcial vira a fonte de verdade do invariante: o Postgres
// nunca deixa existir uma 2ª linha com padrao=true, mesmo sob corrida.
export class AddAppLanguagesSingleDefaultIndex1700000174000 implements MigrationInterface {
  name = 'AddAppLanguagesSingleDefaultIndex1700000174000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Se a corrida já deixou mais de um padrao=true no ambiente, mantém só o
    // mais recentemente atualizado antes de criar a unique (senão a criação
    // falha).
    await queryRunner.query(`
      UPDATE app_languages SET padrao = false
      WHERE padrao = true
        AND id NOT IN (
          SELECT id FROM app_languages WHERE padrao = true ORDER BY updated_at DESC, id DESC LIMIT 1
        )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS ux_app_languages_single_default ON app_languages ((padrao)) WHERE padrao = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS ux_app_languages_single_default`);
  }
}
