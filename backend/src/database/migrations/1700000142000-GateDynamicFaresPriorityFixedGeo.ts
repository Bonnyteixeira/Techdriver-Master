import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Tarifas Dinâmicas — Achados 5 (prioridade), 6 (valor fixo/misto), 7 (geo).
export class GateDynamicFaresPriorityFixedGeo1700000142000 implements MigrationInterface {
  name = 'GateDynamicFaresPriorityFixedGeo1700000142000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);

    // ── Achado 5 — prioridade na regra ──
    await qr.query(`ALTER TABLE dynamic_fare_rules ADD COLUMN IF NOT EXISTS prioridade INTEGER NOT NULL DEFAULT 0`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_dynamic_fare_rules_prioridade ON dynamic_fare_rules (tenant_id, prioridade DESC) WHERE status = 'ATIVO'`);

    // ── Achado 7 — cercas geográficas + escopo ──
    await qr.query(`CREATE TYPE dynamic_fare_rules_geo_escopo_enum AS ENUM ('QUALQUER','ORIGEM','DESTINO','ORIGEM_OU_DESTINO')`);
    await qr.query(`ALTER TABLE dynamic_fare_rules ADD COLUMN IF NOT EXISTS geofence_ids JSONB NOT NULL DEFAULT '[]'`);
    await qr.query(`ALTER TABLE dynamic_fare_rules ADD COLUMN IF NOT EXISTS geo_escopo dynamic_fare_rules_geo_escopo_enum NOT NULL DEFAULT 'QUALQUER'`);

    // ── Achado 5 — config de combinação por tenant ──
    await qr.query(`CREATE TYPE dynamic_fare_tenant_config_modo_enum AS ENUM ('SOMA','PRIORIDADE')`);
    await qr.query(`
      CREATE TABLE dynamic_fare_tenant_config (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id      UUID NOT NULL,
        modo_combinacao dynamic_fare_tenant_config_modo_enum NOT NULL DEFAULT 'SOMA',
        updated_at     TIMESTAMP NOT NULL DEFAULT now()
      )`);
    await qr.query(`CREATE UNIQUE INDEX uq_dynamic_fare_tenant_config_tenant ON dynamic_fare_tenant_config (tenant_id)`);

    // ── Achado 6 — valor fixo/misto vive DENTRO de horarios (jsonb) ──
    // Backfill: toda faixa existente ganha tipo=PERCENTUAL, valorFixo=0 (comportamento idêntico).
    await qr.query(`
      UPDATE dynamic_fare_rules
      SET horarios = (
        SELECT COALESCE(jsonb_agg(
          CASE WHEN h ? 'tipo' THEN h
               ELSE h || jsonb_build_object('tipo','PERCENTUAL','valorFixo',0) END
        ), '[]'::jsonb)
        FROM jsonb_array_elements(horarios) h
      )
      WHERE jsonb_typeof(horarios) = 'array' AND jsonb_array_length(horarios) > 0
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS dynamic_fare_tenant_config`);
    await qr.query(`DROP TYPE IF EXISTS dynamic_fare_tenant_config_modo_enum`);
    await qr.query(`DROP INDEX IF EXISTS idx_dynamic_fare_rules_prioridade`);
    await qr.query(`ALTER TABLE dynamic_fare_rules DROP COLUMN IF EXISTS prioridade`);
    await qr.query(`ALTER TABLE dynamic_fare_rules DROP COLUMN IF EXISTS geofence_ids`);
    await qr.query(`ALTER TABLE dynamic_fare_rules DROP COLUMN IF EXISTS geo_escopo`);
    await qr.query(`DROP TYPE IF EXISTS dynamic_fare_rules_geo_escopo_enum`);
  }
}
