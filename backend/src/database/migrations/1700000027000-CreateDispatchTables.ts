import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Central de Despacho — métodos/raio/exceções/modelos operacionais de
// distribuição de corridas, configuráveis por formulário (fase 3 do roadmap). 3
// tabelas independentes entre si: dispatch_settings (config singleton por escopo —
// Matriz com tenant_id NULL ou uma franquia específica; sem UNIQUE em tenant_id porque
// Postgres não deduplica NULLs, a garantia de 1 linha por escopo é feita em código),
// dispatch_category_rules (regra por categoria de serviço) e dispatch_models
// (biblioteca de configurações prontas, ex. "Modelo Uber").
export class CreateDispatchTables1700000027000 implements MigrationInterface {
  name = 'CreateDispatchTables1700000027000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE dispatch_settings (
        id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id UUID,
        metodos   JSONB,
        raio      JSONB,
        excecoes  JSONB,
        gerais    JSONB
      );
      CREATE INDEX IDX_dispatch_settings_tenant_id ON dispatch_settings (tenant_id);

      CREATE TABLE dispatch_category_rules (
        id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id           UUID,
        categoria_id        UUID NOT NULL,
        metodo              VARCHAR(40) NOT NULL DEFAULT 'OFERTA_ABERTA',
        tempo_aceite_seg    INT NOT NULL DEFAULT 15,
        raio_inicial_km     DECIMAL(6,2) NOT NULL DEFAULT 3,
        raio_maximo_km      DECIMAL(6,2) NOT NULL DEFAULT 10,
        expansao_automatica BOOLEAN NOT NULL DEFAULT true,
        ativo               BOOLEAN NOT NULL DEFAULT true
      );
      CREATE INDEX IDX_dispatch_category_rules_tenant_id ON dispatch_category_rules (tenant_id);
      CREATE INDEX IDX_dispatch_category_rules_categoria_id ON dispatch_category_rules (categoria_id);

      CREATE TABLE dispatch_models (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id        UUID,
        nome             VARCHAR(160) NOT NULL,
        descricao        TEXT,
        metodo_principal VARCHAR(40) NOT NULL,
        configuracoes    JSONB NOT NULL,
        padrao           BOOLEAN NOT NULL DEFAULT false,
        criado_em        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_dispatch_models_tenant_id ON dispatch_models (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS dispatch_models;
      DROP TABLE IF EXISTS dispatch_category_rules;
      DROP TABLE IF EXISTS dispatch_settings;
    `);
  }
}
