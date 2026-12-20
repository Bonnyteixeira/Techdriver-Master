import { MigrationInterface, QueryRunner } from 'typeorm';

// Progressão de motoristas (categorias por desempenho + níveis de fidelidade).
// Backfill: todo motorista com veículo ATIVO ganha a categoria desse veículo
// como LEGADO — ligar a progressão nunca tira uma categoria que o motorista
// já atendia hoje.
export class ProgressaoMotorista1700000296000 implements MigrationInterface {
  name = 'ProgressaoMotorista1700000296000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS progressao_politicas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NULL REFERENCES tenants(id) ON DELETE CASCADE,
        config jsonb NOT NULL DEFAULT '{}'::jsonb,
        updated_by uuid NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_progressao_politicas_tenant ON progressao_politicas (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid))`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS categoria_requisitos (
        categoria_id uuid PRIMARY KEY REFERENCES service_categories(id) ON DELETE CASCADE,
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        entrada boolean NOT NULL DEFAULT false,
        perfil_id varchar(30) NULL,
        personalizado jsonb NULL,
        veiculo jsonb NULL,
        ordem int NOT NULL DEFAULT 0,
        updated_by uuid NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await qr.query(`CREATE INDEX IF NOT EXISTS ix_categoria_requisitos_tenant ON categoria_requisitos (tenant_id)`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS motorista_categorias (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        motorista_id uuid NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        categoria_id uuid NOT NULL REFERENCES service_categories(id) ON DELETE CASCADE,
        status varchar(12) NOT NULL CHECK (status IN ('ATIVA','AVISO','REMOVIDA')),
        origem varchar(12) NOT NULL CHECK (origem IN ('ENTRADA','PROMOCAO','LEGADO','MANUAL')),
        fixada boolean NOT NULL DEFAULT false,
        recebendo boolean NOT NULL DEFAULT true,
        aviso_em timestamptz NULL,
        aviso_motivo text NULL,
        concedida_em timestamptz NOT NULL DEFAULT now(),
        removida_em timestamptz NULL,
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_motorista_categoria UNIQUE (motorista_id, categoria_id)
      )`);
    await qr.query(`CREATE INDEX IF NOT EXISTS ix_motorista_categorias_tenant_cat ON motorista_categorias (tenant_id, categoria_id, status)`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS motorista_progresso (
        motorista_id uuid PRIMARY KEY REFERENCES motoristas(id) ON DELETE CASCADE,
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        metricas jsonb NOT NULL,
        nivel_codigo varchar(30) NULL,
        nivel_garantido_ate date NULL,
        ciclo_inicio date NULL,
        ciclo_fim date NULL,
        beneficios_ativos boolean NOT NULL DEFAULT false,
        beneficios_motivo text NULL,
        calculado_em timestamptz NOT NULL DEFAULT now()
      )`);
    await qr.query(`CREATE INDEX IF NOT EXISTS ix_motorista_progresso_tenant ON motorista_progresso (tenant_id, nivel_codigo)`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS progressao_eventos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        motorista_id uuid NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        tipo varchar(20) NOT NULL,
        categoria_id uuid NULL REFERENCES service_categories(id) ON DELETE SET NULL,
        nivel varchar(30) NULL,
        descricao text NOT NULL,
        detalhe jsonb NULL,
        criado_por uuid NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await qr.query(`CREATE INDEX IF NOT EXISTS ix_progressao_eventos_motorista ON progressao_eventos (motorista_id, created_at DESC)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS ix_progressao_eventos_tenant ON progressao_eventos (tenant_id, created_at DESC)`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS progressao_estado (
        chave varchar(60) PRIMARY KEY,
        valor timestamptz NOT NULL
      )`);

    // Backfill LEGADO: categoria de cada veículo ATIVO vinculado.
    await qr.query(`
      INSERT INTO motorista_categorias (tenant_id, motorista_id, categoria_id, status, origem)
      SELECT DISTINCT m.tenant_id, m.id, v.service_category_id, 'ATIVA', 'LEGADO'
        FROM veiculos v
        JOIN motoristas m ON m.id = v.motorista_id AND m.deleted_at IS NULL
        JOIN service_categories sc ON sc.id = v.service_category_id AND sc.tenant_id = m.tenant_id
       WHERE v.status = 'ATIVO' AND v.deleted_at IS NULL AND v.service_category_id IS NOT NULL
      ON CONFLICT (motorista_id, categoria_id) DO NOTHING`);
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS progressao_estado`);
    await qr.query(`DROP TABLE IF EXISTS progressao_eventos`);
    await qr.query(`DROP TABLE IF EXISTS motorista_progresso`);
    await qr.query(`DROP TABLE IF EXISTS motorista_categorias`);
    await qr.query(`DROP TABLE IF EXISTS categoria_requisitos`);
    await qr.query(`DROP TABLE IF EXISTS progressao_politicas`);
  }
}
