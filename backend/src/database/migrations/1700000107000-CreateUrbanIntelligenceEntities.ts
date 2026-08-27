import { MigrationInterface, QueryRunner } from 'typeorm';

// Central de Inteligência Urbana — as 3 entidades genuinamente novas do
// módulo (Zonas Urbanas/Áreas Operacionais/Mapa de Calor/Insights reusam
// tabelas já existentes, ver 1700000106000 e o módulo backend/src/urban-intelligence).
export class CreateUrbanIntelligenceEntities1700000107000 implements MigrationInterface {
  name = 'CreateUrbanIntelligenceEntities1700000107000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "strategic_points_tipo_enum" AS ENUM ('HOSPITAL', 'AEROPORTO', 'RODOVIARIA', 'UNIVERSIDADE', 'SHOPPING', 'ESTADIO', 'PARQUE', 'PONTO_TURISTICO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE "urban_events_tipo_enum" AS ENUM ('SHOW', 'FEIRA', 'CONGRESSO', 'EXPOSICAO', 'ESPORTIVO', 'FESTA_REGIONAL');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE "urban_events_impacto_enum" AS ENUM ('BAIXO', 'MEDIO', 'ALTO', 'MUITO_ALTO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE "urban_events_status_enum" AS ENUM ('PLANEJADO', 'EM_ANDAMENTO', 'ENCERRADO', 'CANCELADO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS strategic_points (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NULL,
        cidade_id         UUID NOT NULL,
        nome              VARCHAR NOT NULL,
        tipo              "strategic_points_tipo_enum" NOT NULL,
        lat               NUMERIC(10,7) NOT NULL,
        lng               NUMERIC(10,7) NOT NULL,
        endereco          TEXT NULL,
        descricao         TEXT NULL,
        ativo             BOOLEAN NOT NULL DEFAULT true,
        created_at        TIMESTAMP NOT NULL DEFAULT now(),
        updated_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS IDX_strategic_points_tenant ON strategic_points (tenant_id);
      CREATE INDEX IF NOT EXISTS IDX_strategic_points_cidade ON strategic_points (cidade_id);
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS urban_events (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NULL,
        cidade_id         UUID NOT NULL,
        nome              VARCHAR NOT NULL,
        tipo              "urban_events_tipo_enum" NOT NULL,
        data_inicio       TIMESTAMP NOT NULL,
        data_fim          TIMESTAMP NOT NULL,
        lat               NUMERIC(10,7) NULL,
        lng               NUMERIC(10,7) NULL,
        raio_impacto_metros INTEGER NOT NULL DEFAULT 1000,
        impacto_esperado  "urban_events_impacto_enum" NOT NULL DEFAULT 'MEDIO',
        status            "urban_events_status_enum" NOT NULL DEFAULT 'PLANEJADO',
        local             TEXT NULL,
        descricao         TEXT NULL,
        created_at        TIMESTAMP NOT NULL DEFAULT now(),
        updated_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS IDX_urban_events_tenant ON urban_events (tenant_id);
      CREATE INDEX IF NOT EXISTS IDX_urban_events_cidade ON urban_events (cidade_id);
      CREATE INDEX IF NOT EXISTS IDX_urban_events_data_fim ON urban_events (data_fim);
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS critical_routes (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NULL,
        cidade_id         UUID NOT NULL,
        nome              VARCHAR NOT NULL,
        origem_endereco   VARCHAR NOT NULL,
        origem_lat        NUMERIC(10,7) NOT NULL,
        origem_lng        NUMERIC(10,7) NOT NULL,
        destino_endereco  VARCHAR NOT NULL,
        destino_lat       NUMERIC(10,7) NOT NULL,
        destino_lng       NUMERIC(10,7) NOT NULL,
        ativa             BOOLEAN NOT NULL DEFAULT true,
        created_at        TIMESTAMP NOT NULL DEFAULT now(),
        updated_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS IDX_critical_routes_tenant ON critical_routes (tenant_id);
      CREATE INDEX IF NOT EXISTS IDX_critical_routes_cidade ON critical_routes (cidade_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS critical_routes;`);
    await qr.query(`DROP TABLE IF EXISTS urban_events;`);
    await qr.query(`DROP TABLE IF EXISTS strategic_points;`);
    await qr.query(`DROP TYPE IF EXISTS "urban_events_status_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "urban_events_impacto_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "urban_events_tipo_enum";`);
    await qr.query(`DROP TYPE IF EXISTS "strategic_points_tipo_enum";`);
  }
}
