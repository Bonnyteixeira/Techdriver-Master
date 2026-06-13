import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBusinessTables1700000007000 implements MigrationInterface {
  name = 'CreateBusinessTables1700000007000';

  async up(qr: QueryRunner): Promise<void> {
    // Contracts
    await qr.query(`
      CREATE TYPE "contracts_type_enum" AS ENUM ('FRANQUIA', 'WHITE_LABEL', 'PARCERIA');
      CREATE TYPE "contracts_status_enum" AS ENUM ('RASCUNHO', 'PENDENTE_ASSINATURA', 'ATIVO', 'VENCIDO', 'CANCELADO', 'RENOVADO');

      CREATE TABLE IF NOT EXISTS contracts (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id        UUID,
        contract_type    "contracts_type_enum" NOT NULL DEFAULT 'FRANQUIA',
        party_name       VARCHAR(255) NOT NULL,
        party_document   VARCHAR(20),
        party_email      VARCHAR(255),
        title            VARCHAR(255) NOT NULL,
        description      TEXT,
        file_url         TEXT,
        signed_at        TIMESTAMPTZ,
        starts_at        DATE,
        expires_at       DATE,
        monthly_value    NUMERIC(12,2) DEFAULT 0,
        royalty_percent  NUMERIC(5,2) DEFAULT 0,
        status           "contracts_status_enum" NOT NULL DEFAULT 'RASCUNHO',
        created_by       UUID,
        version          INTEGER NOT NULL DEFAULT 1,
        notes            TEXT,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS idx_contracts_tenant ON contracts(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_contracts_status  ON contracts(status);
    `);

    // Support tickets
    await qr.query(`
      CREATE TYPE "ticket_category_enum" AS ENUM ('OPERACIONAL','FINANCEIRO','TECNICO','JURIDICO','MARKETING','OUTRO');
      CREATE TYPE "ticket_priority_enum" AS ENUM ('BAIXA','MEDIA','ALTA','CRITICA');
      CREATE TYPE "ticket_status_enum"   AS ENUM ('ABERTO','EM_ATENDIMENTO','AGUARDANDO_CLIENTE','RESOLVIDO','FECHADO');

      CREATE TABLE IF NOT EXISTS support_tickets (
        id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id        UUID,
        subject          VARCHAR(255) NOT NULL,
        description      TEXT NOT NULL,
        category         "ticket_category_enum" NOT NULL DEFAULT 'OPERACIONAL',
        priority         "ticket_priority_enum" NOT NULL DEFAULT 'MEDIA',
        status           "ticket_status_enum"   NOT NULL DEFAULT 'ABERTO',
        opened_by        UUID,
        assigned_to      UUID,
        sla_deadline     TIMESTAMPTZ,
        resolved_at      TIMESTAMPTZ,
        resolution_notes TEXT,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS idx_tickets_tenant   ON support_tickets(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_tickets_status   ON support_tickets(status);
      CREATE INDEX IF NOT EXISTS idx_tickets_priority ON support_tickets(priority);
    `);

    // Ticket messages
    await qr.query(`
      CREATE TABLE IF NOT EXISTS ticket_messages (
        id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id      UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
        author_id      UUID NOT NULL,
        author_name    VARCHAR(255) NOT NULL,
        content        TEXT NOT NULL,
        is_internal    BOOLEAN NOT NULL DEFAULT false,
        attachment_url TEXT,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages(ticket_id);
    `);

    // Service categories
    await qr.query(`
      CREATE TYPE "service_type_enum" AS ENUM ('PASSENGER','MOTOTAXI','DELIVERY','CORPORATE','SCHEDULED');

      CREATE TABLE IF NOT EXISTS service_categories (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id         UUID,
        name              VARCHAR(100) NOT NULL,
        description       TEXT,
        service_type      "service_type_enum" NOT NULL DEFAULT 'PASSENGER',
        base_fare         NUMERIC(10,2) NOT NULL DEFAULT 0,
        price_per_km      NUMERIC(10,4) NOT NULL DEFAULT 0,
        price_per_minute  NUMERIC(10,4) NOT NULL DEFAULT 0,
        minimum_fare      NUMERIC(10,2) NOT NULL DEFAULT 0,
        icon_url          TEXT,
        active            BOOLEAN NOT NULL DEFAULT true,
        allows_scheduling BOOLEAN NOT NULL DEFAULT false,
        max_weight_kg     NUMERIC(8,2),
        created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS idx_service_categories_tenant ON service_categories(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_service_categories_type   ON service_categories(service_type);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS service_categories CASCADE`);
    await qr.query(`DROP TYPE IF EXISTS "service_type_enum"`);
    await qr.query(`DROP TABLE IF EXISTS ticket_messages CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS support_tickets CASCADE`);
    await qr.query(`DROP TYPE IF EXISTS "ticket_status_enum"`);
    await qr.query(`DROP TYPE IF EXISTS "ticket_priority_enum"`);
    await qr.query(`DROP TYPE IF EXISTS "ticket_category_enum"`);
    await qr.query(`DROP TABLE IF EXISTS contracts CASCADE`);
    await qr.query(`DROP TYPE IF EXISTS "contracts_status_enum"`);
    await qr.query(`DROP TYPE IF EXISTS "contracts_type_enum"`);
  }
}
