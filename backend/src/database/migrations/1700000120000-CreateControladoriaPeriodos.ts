import { MigrationInterface, QueryRunner } from 'typeorm';

// FASE 2 — Motor de Controladoria (bloqueador C10): períodos contábeis com
// fechamento mensal. `tenant_id` NULL = período de rede (consolidação Matriz).
// Índice único parcial garante 1 linha por (tenant, ano, mês) tratando NULL
// como um valor único (COALESCE), já que UNIQUE nativo do Postgres não casa
// NULL = NULL.
export class CreateControladoriaPeriodos1700000120000 implements MigrationInterface {
  name = 'CreateControladoriaPeriodos1700000120000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'controladoria_periodos_status_enum') THEN
          CREATE TYPE controladoria_periodos_status_enum AS ENUM ('ABERTO', 'EM_FECHAMENTO', 'FECHADO');
        END IF;
      END $$;
    `);
    await qr.query(`
      CREATE TABLE IF NOT EXISTS controladoria_periodos (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id uuid NULL,
        ano int NOT NULL,
        mes int NOT NULL CHECK (mes BETWEEN 1 AND 12),
        status controladoria_periodos_status_enum NOT NULL DEFAULT 'ABERTO',
        fechado_por uuid NULL,
        fechado_em timestamp NULL,
        reaberto_por uuid NULL,
        reaberto_em timestamp NULL,
        motivo_reabertura text NULL,
        snapshot_dre jsonb NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_controladoria_periodo
        ON controladoria_periodos (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), ano, mes)
    `);
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_controladoria_periodos_lookup
        ON controladoria_periodos (tenant_id, ano, mes, status)
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS controladoria_periodos`);
    await qr.query(`DROP TYPE IF EXISTS controladoria_periodos_status_enum`);
  }
}
