import { MigrationInterface, QueryRunner } from 'typeorm';

// "Fazer uma Reclamação" (app motorista) — reaproveita o motor de tickets já
// existente (support_tickets/ticket_messages, backend/src/support) em vez de
// duplicar uma central de reclamações paralela: protocolo, status,
// timeline/mensagens e auditoria já são reais ali. Só duas coisas novas:
// anexos na abertura (support_tickets.anexos) e o catálogo de categorias
// exibidas no app, editorial (complaint_categories) — cada uma mapeada pra
// um bucket real de TicketCategory (support_tickets.category) pra continuar
// filtrando/relatando certo em Central de Atendimento.
export class CreateComplaintCategories1700000079000 implements MigrationInterface {
  name = 'CreateComplaintCategories1700000079000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE support_tickets ADD COLUMN anexos JSONB NOT NULL DEFAULT '[]';

      CREATE TABLE complaint_categories (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id       UUID NULL,
        nome            VARCHAR NOT NULL,
        ticket_category VARCHAR NOT NULL DEFAULT 'OUTRO',
        ativo           BOOLEAN NOT NULL DEFAULT true,
        ordem           INTEGER NOT NULL DEFAULT 0,
        created_at      TIMESTAMP NOT NULL DEFAULT now(),
        updated_at      TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_complaint_categories_tenant ON complaint_categories (tenant_id);

      INSERT INTO complaint_categories (nome, ticket_category, ordem) VALUES
        ('Atendimento',    'OPERACIONAL', 0),
        ('Corridas',       'OPERACIONAL', 1),
        ('Pagamentos',     'FINANCEIRO',  2),
        ('Carteira',       'FINANCEIRO',  3),
        ('Documentação',   'TECNICO',     4),
        ('Veículo',        'OPERACIONAL', 5),
        ('Aplicativo',     'TECNICO',     6),
        ('Tarifas',        'FINANCEIRO',  7),
        ('Operação',       'OPERACIONAL', 8),
        ('Outro Assunto',  'OUTRO',       9);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS complaint_categories;
      ALTER TABLE support_tickets DROP COLUMN IF EXISTS anexos;
    `);
  }
}
