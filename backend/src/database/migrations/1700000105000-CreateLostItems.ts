import { MigrationInterface, QueryRunner } from 'typeorm';

// "Objetos Perdidos" (app passageiro) — mesma decisão de reuso já aplicada
// em "Fazer uma Reclamação": reaproveita o motor de tickets já existente
// (support_tickets/ticket_messages, backend/src/support) em vez de duplicar
// um módulo paralelo. tipo=OBJETO_PERDIDO (protocolo "OP-..."), corrida
// relacionada usa relacionadoTipo=CORRIDA/relacionadoId (já existente).
// lost_item_stage é um sub-status extra só pra este tipo, mesmo espírito de
// incident_stage pra tipo=INCIDENTE. delivery_method/delivery_fee_cents:
// estrutura preparada pra cobrança de taxa de devolução futura — nunca
// cobrado ainda (decisão explícita do prompt).
export class CreateLostItems1700000105000 implements MigrationInterface {
  name = 'CreateLostItems1700000105000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE "ticket_tipo_enum" ADD VALUE IF NOT EXISTS 'OBJETO_PERDIDO';`);

    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "lost_item_stage_enum" AS ENUM ('ABERTO', 'EM_ANALISE', 'MOTORISTA_NOTIFICADO', 'OBJETO_ENCONTRADO', 'EM_DEVOLUCAO', 'CONCLUIDO', 'ENCERRADO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE "lost_item_driver_response_enum" AS ENUM ('PENDENTE', 'OBJETO_ENCONTRADO', 'NAO_LOCALIZADO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE "lost_item_delivery_method_enum" AS ENUM ('RETIRADA', 'ENTREGA');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await qr.query(`
      ALTER TABLE "support_tickets"
        ADD COLUMN IF NOT EXISTS "lost_item_stage" "lost_item_stage_enum" NULL,
        ADD COLUMN IF NOT EXISTS "lost_item_driver_response" "lost_item_driver_response_enum" NULL,
        ADD COLUMN IF NOT EXISTS "lost_item_delivery_method" "lost_item_delivery_method_enum" NULL,
        ADD COLUMN IF NOT EXISTS "lost_item_delivery_fee_cents" INTEGER NULL;
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS lost_item_categories (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id       UUID NULL,
        nome            VARCHAR NOT NULL,
        ativo           BOOLEAN NOT NULL DEFAULT true,
        ordem           INTEGER NOT NULL DEFAULT 0,
        created_at      TIMESTAMP NOT NULL DEFAULT now(),
        updated_at      TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS IDX_lost_item_categories_tenant ON lost_item_categories (tenant_id);

      INSERT INTO lost_item_categories (nome, ordem) VALUES
        ('Celular',    0),
        ('Carteira',   1),
        ('Documentos', 2),
        ('Mochila',    3),
        ('Bolsa',      4),
        ('Chaves',     5),
        ('Óculos',     6),
        ('Notebook',   7),
        ('Outros',     8);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS lost_item_categories;`);
    await qr.query(`
      ALTER TABLE "support_tickets"
        DROP COLUMN IF EXISTS "lost_item_stage",
        DROP COLUMN IF EXISTS "lost_item_driver_response",
        DROP COLUMN IF EXISTS "lost_item_delivery_method",
        DROP COLUMN IF EXISTS "lost_item_delivery_fee_cents";
    `);
    await qr.query(`DROP TYPE IF EXISTS "lost_item_stage_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "lost_item_driver_response_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "lost_item_delivery_method_enum";`);
    // Postgres não suporta DROP VALUE em enum — 'OBJETO_PERDIDO' fica no tipo
    // sem uso (mesma limitação já documentada nas outras migrations de enum).
  }
}
