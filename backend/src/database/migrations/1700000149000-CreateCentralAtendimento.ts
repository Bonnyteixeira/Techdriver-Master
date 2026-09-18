import { MigrationInterface, QueryRunner } from 'typeorm';

// Remediação Central de Atendimento (2026-09) — auditoria de 10/09/2026.
//
// Substitui os 5 serviços localStorage do protótipo frontend por persistência
// real, multi-tenant e auditável:
//   • atendimentos                       (registro operacional core — A-C1)
//   • clientes_frequentes                (CRM avulso, PII, LGPD — A-C2)
//   • configuracoes_central_atendimento  (config por tenant — A-A4)
//
// Também: conceito de passageiro AVULSO em `passageiros` (A-C4) e o papel
// funcional ATTENDANT em users_role_enum (Fase 10).
export class CreateCentralAtendimento1700000149000 implements MigrationInterface {
  name = 'CreateCentralAtendimento1700000149000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);

    // ── Enums ──────────────────────────────────────────────────────────
    await qr.query(`DO $$ BEGIN
      CREATE TYPE atendimentos_canal_enum AS ENUM ('TELEFONE', 'WHATSAPP');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await qr.query(`DO $$ BEGIN
      CREATE TYPE atendimentos_tipo_destino_enum AS ENUM ('CORRIDA', 'AGENDAMENTO');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await qr.query(`DO $$ BEGIN
      CREATE TYPE atendimentos_status_enum AS ENUM ('ATIVO', 'CANCELADO');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await qr.query(`DO $$ BEGIN
      CREATE TYPE passageiros_origem_cadastro_enum AS ENUM ('APP', 'PAINEL', 'CENTRAL_ATENDIMENTO');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$`);

    // ── atendimentos ──────────────────────────────────────────────────
    await qr.query(`CREATE TABLE IF NOT EXISTS atendimentos (
      id                  uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      tenant_id           uuid NOT NULL,
      corrida_id          uuid NOT NULL,
      tipo_destino        atendimentos_tipo_destino_enum NOT NULL DEFAULT 'CORRIDA',
      operador_user_id    uuid NOT NULL,
      canal               atendimentos_canal_enum NOT NULL,
      cliente_nome        varchar NOT NULL,
      cliente_telefone    varchar NOT NULL,
      passageiro_id       uuid,
      categoria_id        uuid,
      valor_estimado      numeric(10,2) NOT NULL DEFAULT 0,
      observacoes         text,
      status              atendimentos_status_enum NOT NULL DEFAULT 'ATIVO',
      cancelamento_motivo text,
      created_at          timestamptz NOT NULL DEFAULT now(),
      updated_at          timestamptz NOT NULL DEFAULT now()
    )`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_atendimentos_tenant ON atendimentos (tenant_id)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_atendimentos_tenant_created ON atendimentos (tenant_id, created_at DESC)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_atendimentos_corrida ON atendimentos (corrida_id)`);

    // ── clientes_frequentes ───────────────────────────────────────────
    await qr.query(`CREATE TABLE IF NOT EXISTS clientes_frequentes (
      id                   uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      tenant_id            uuid NOT NULL,
      nome                 varchar NOT NULL,
      telefone             varchar NOT NULL,
      whatsapp             varchar,
      endereco_principal   varchar NOT NULL,
      endereco_secundario  varchar,
      observacoes          text,
      passageiro_id        uuid,
      ativo                boolean NOT NULL DEFAULT true,
      created_at           timestamptz NOT NULL DEFAULT now(),
      updated_at           timestamptz NOT NULL DEFAULT now(),
      deleted_at           timestamptz
    )`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_clientes_frequentes_tenant ON clientes_frequentes (tenant_id)`);
    // Dedupe por (tenant_id, telefone) — só entre linhas não removidas.
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_cliente_frequente_tenant_telefone
      ON clientes_frequentes (tenant_id, telefone) WHERE deleted_at IS NULL`);

    // ── configuracoes_central_atendimento ─────────────────────────────
    await qr.query(`CREATE TABLE IF NOT EXISTS configuracoes_central_atendimento (
      tenant_id                   uuid PRIMARY KEY,
      permitir_telefone           boolean NOT NULL DEFAULT true,
      permitir_whatsapp           boolean NOT NULL DEFAULT true,
      permitir_agendamento        boolean NOT NULL DEFAULT true,
      cadastro_automatico_cliente boolean NOT NULL DEFAULT true,
      historico_enderecos         boolean NOT NULL DEFAULT true,
      enderecos_favoritos         boolean NOT NULL DEFAULT true,
      updated_at                  timestamptz NOT NULL DEFAULT now()
    )`);

    // ── passageiros — passageiro avulso (A-C4) ────────────────────────
    await qr.query(`ALTER TABLE passageiros ADD COLUMN IF NOT EXISTS origem_cadastro passageiros_origem_cadastro_enum NOT NULL DEFAULT 'APP'`);
    await qr.query(`ALTER TABLE passageiros ADD COLUMN IF NOT EXISTS avulso boolean NOT NULL DEFAULT false`);
    // e-mail passa a ser opcional (avulso não tem). O índice unique já existente
    // permite múltiplos NULL no Postgres.
    await qr.query(`ALTER TABLE passageiros ALTER COLUMN email DROP NOT NULL`);
    // Caminho quente do find-or-create do avulso.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_passageiros_tenant_phone ON passageiros (tenant_id, phone)`);

    // ── Papel funcional ATTENDANT (Fase 10) ──────────────────────────
    await qr.query(`ALTER TYPE users_role_enum ADD VALUE IF NOT EXISTS 'ATTENDANT'`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS atendimentos`);
    await qr.query(`DROP TABLE IF EXISTS clientes_frequentes`);
    await qr.query(`DROP TABLE IF EXISTS configuracoes_central_atendimento`);
    await qr.query(`DROP INDEX IF EXISTS idx_passageiros_tenant_phone`);
    await qr.query(`ALTER TABLE passageiros DROP COLUMN IF EXISTS origem_cadastro`);
    await qr.query(`ALTER TABLE passageiros DROP COLUMN IF EXISTS avulso`);
    await qr.query(`DROP TYPE IF EXISTS atendimentos_canal_enum`);
    await qr.query(`DROP TYPE IF EXISTS atendimentos_tipo_destino_enum`);
    await qr.query(`DROP TYPE IF EXISTS atendimentos_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS passageiros_origem_cadastro_enum`);
    // users_role_enum 'ATTENDANT' e o NOT NULL de passageiros.email não são
    // revertidos — remover valor de enum exige recriar o tipo, e re-impor o
    // NOT NULL quebraria qualquer passageiro avulso já criado. Migration
    // dedicada se for realmente necessário reverter.
  }
}
