import { MigrationInterface, QueryRunner } from 'typeorm';

// Central SOS passa a ser reaproveitada também pelo app passageiro
// (mobile/src/modules/shared/sos). `security_occurrences` já tinha
// `motorista_id`/`passageiro_id` nullable desde sempre (rastreia os dois lados
// da corrida numa ocorrência) — só `security_panic_events` (Botão de Pânico)
// ficou hardcoded pro motorista (`motorista_id` NOT NULL). Mesmo padrão da
// migration AddPassageiroIdToHelpArticleInteractions1700000095000: uma linha
// nunca tem os dois preenchidos, sempre exatamente um.
export class AddPassageiroToSecurityPanicEvents1700000096000 implements MigrationInterface {
  name = 'AddPassageiroToSecurityPanicEvents1700000096000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE security_panic_events ALTER COLUMN motorista_id DROP NOT NULL;
      ALTER TABLE security_panic_events ADD COLUMN passageiro_id uuid;
      ALTER TABLE security_panic_events ADD COLUMN passageiro_nome varchar;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE security_panic_events DROP COLUMN IF EXISTS passageiro_nome;
      ALTER TABLE security_panic_events DROP COLUMN IF EXISTS passageiro_id;
      ALTER TABLE security_panic_events ALTER COLUMN motorista_id SET NOT NULL;
    `);
  }
}
