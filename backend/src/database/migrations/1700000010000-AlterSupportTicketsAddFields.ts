import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlterSupportTicketsAddFields1700000010000 implements MigrationInterface {
  name = 'AlterSupportTicketsAddFields1700000010000';

  async up(qr: QueryRunner): Promise<void> {
    // Adiciona URGENTE como nível intermediário entre ALTA e CRITICA (statement
    // isolado: ALTER TYPE ... ADD VALUE não pode ser usado na mesma transação
    // em que o novo valor é referenciado).
    await qr.query(`ALTER TYPE "ticket_priority_enum" ADD VALUE IF NOT EXISTS 'URGENTE' BEFORE 'CRITICA';`);

    await qr.query(`
      CREATE TYPE "ticket_tipo_enum" AS ENUM ('CHAMADO', 'SOLICITACAO', 'INCIDENTE');
      CREATE TYPE "incident_stage_enum" AS ENUM ('ABERTO', 'INVESTIGANDO', 'CORRIGINDO', 'MONITORANDO', 'RESOLVIDO');
      CREATE TYPE "relacionado_tipo_enum" AS ENUM ('MOTORISTA', 'PASSAGEIRO', 'CORRIDA', 'FRANQUIA', 'FUNCIONARIO', 'MODULO');

      ALTER TABLE support_tickets
        ADD COLUMN IF NOT EXISTS tipo                  "ticket_tipo_enum" NOT NULL DEFAULT 'CHAMADO',
        ADD COLUMN IF NOT EXISTS protocolo              VARCHAR(30),
        ADD COLUMN IF NOT EXISTS subcategoria           VARCHAR(120),
        ADD COLUMN IF NOT EXISTS relacionado_tipo       "relacionado_tipo_enum",
        ADD COLUMN IF NOT EXISTS relacionado_id         VARCHAR(64),
        ADD COLUMN IF NOT EXISTS incident_stage         "incident_stage_enum",
        ADD COLUMN IF NOT EXISTS satisfaction_rating    INTEGER,
        ADD COLUMN IF NOT EXISTS satisfaction_comment   TEXT;

      CREATE INDEX IF NOT EXISTS idx_tickets_tipo ON support_tickets(tipo);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_protocolo ON support_tickets(protocolo) WHERE protocolo IS NOT NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    // Postgres não suporta remover um valor de enum (ALTER TYPE ... DROP VALUE
    // não existe) — o valor 'URGENTE' adicionado ao ticket_priority_enum no up()
    // permanece no tipo após o revert; isso é inofensivo (coluna volta a não
    // ser usada com esse valor pelas telas do app).
    await qr.query(`
      DROP INDEX IF EXISTS idx_tickets_protocolo;
      DROP INDEX IF EXISTS idx_tickets_tipo;

      ALTER TABLE support_tickets
        DROP COLUMN IF EXISTS tipo,
        DROP COLUMN IF EXISTS protocolo,
        DROP COLUMN IF EXISTS subcategoria,
        DROP COLUMN IF EXISTS relacionado_tipo,
        DROP COLUMN IF EXISTS relacionado_id,
        DROP COLUMN IF EXISTS incident_stage,
        DROP COLUMN IF EXISTS satisfaction_rating,
        DROP COLUMN IF EXISTS satisfaction_comment;

      DROP TYPE IF EXISTS "relacionado_tipo_enum";
      DROP TYPE IF EXISTS "incident_stage_enum";
      DROP TYPE IF EXISTS "ticket_tipo_enum";
    `);
  }
}
