import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Cercas Geográficas — geofencing configurável por formulário (fase 3 do
// roadmap). Uma única tabela: tenant_id NULL = cerca de rede (criada pela Matriz,
// visível para todas as franquias, mesmo comportamento do protótipo local em
// localStorage); cidade_nome não é coluna própria, resolvida por lookup contra
// CitiesService (mesmo padrão do Corporativo/Central de Despacho).
export class CreateGeofencesTable1700000028000 implements MigrationInterface {
  name = 'CreateGeofencesTable1700000028000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE geofences_status_enum AS ENUM ('Ativa','Inativa');
      CREATE TYPE geofences_tipo_cobertura_enum AS ENUM ('CIDADE_INTEIRA','PERSONALIZADA');
      CREATE TYPE geofences_tipo_desenho_enum AS ENUM ('POLIGONO','CIRCULO');

      CREATE TABLE geofences (
        id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id             UUID,
        nome                  VARCHAR(160) NOT NULL,
        descricao             TEXT,
        status                geofences_status_enum NOT NULL DEFAULT 'Ativa',
        cidade_id             UUID NOT NULL,
        tipo_cobertura        geofences_tipo_cobertura_enum NOT NULL DEFAULT 'PERSONALIZADA',
        tipo_desenho          geofences_tipo_desenho_enum NOT NULL DEFAULT 'POLIGONO',
        poligono              JSONB NOT NULL DEFAULT '[]',
        circulo_centro        JSONB,
        circulo_raio_metros   DECIMAL(10,2) NOT NULL DEFAULT 0,
        centro                JSONB NOT NULL,
        area_km2              DECIMAL(10,2) NOT NULL DEFAULT 0,
        categorias_todas      BOOLEAN NOT NULL DEFAULT true,
        categorias_ids        JSONB NOT NULL DEFAULT '[]',
        regras                JSONB NOT NULL,
        cor                   VARCHAR(9) NOT NULL DEFAULT '#0055FF',
        transparencia         INT NOT NULL DEFAULT 35,
        created_at            TIMESTAMP NOT NULL DEFAULT now(),
        updated_at            TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_geofences_tenant_id ON geofences (tenant_id);
      CREATE INDEX IDX_geofences_cidade_id ON geofences (cidade_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS geofences;
      DROP TYPE IF EXISTS geofences_tipo_desenho_enum;
      DROP TYPE IF EXISTS geofences_tipo_cobertura_enum;
      DROP TYPE IF EXISTS geofences_status_enum;
    `);
  }
}
