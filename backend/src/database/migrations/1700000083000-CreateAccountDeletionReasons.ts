import { MigrationInterface, QueryRunner } from 'typeorm';

// "Excluir Conta" (app motorista) — reaproveita o motor de LGPD já existente
// (lgpd_requests, requestType=EXCLUSAO) em vez de criar uma tabela de
// solicitações paralela: a solicitação já aparece pro Painel Master via
// GET /lgpd/requests, sem nada novo do lado admin. Só duas coisas novas:
// `protocolo` (o motor de LGPD nunca teve um, diferente de support_tickets)
// e o catálogo de motivos exibido no app, editorial — mesmo padrão de
// complaint_categories (1700000079000).
export class CreateAccountDeletionReasons1700000083000 implements MigrationInterface {
  name = 'CreateAccountDeletionReasons1700000083000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE lgpd_requests ADD COLUMN protocolo VARCHAR NULL;

      CREATE TABLE account_deletion_reasons (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NULL,
        nome        VARCHAR NOT NULL,
        ativo       BOOLEAN NOT NULL DEFAULT true,
        ordem       INTEGER NOT NULL DEFAULT 0,
        created_at  TIMESTAMP NOT NULL DEFAULT now(),
        updated_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_account_deletion_reasons_tenant ON account_deletion_reasons (tenant_id);

      INSERT INTO account_deletion_reasons (nome, ordem) VALUES
        ('Não utilizo mais a plataforma', 0),
        ('Problemas técnicos',            1),
        ('Questões financeiras',          2),
        ('Mudança de atividade',          3),
        ('Outro motivo',                  4);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS account_deletion_reasons;
      ALTER TABLE lgpd_requests DROP COLUMN IF EXISTS protocolo;
    `);
  }
}
