import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Gestão Operacional — submódulo Regras Operacionais, o coração do
// módulo: modelo de operação, percentuais de repasse, modo/limites de saque,
// aprovação, timing de repasse e gatilhos de bloqueio. Escopo em cascata via
// tenant_id/categoria/cidade (todos opcionais — NULL = "vale pra todos").
export class CreateOperationalRules1700000045000 implements MigrationInterface {
  name = 'CreateOperationalRules1700000045000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE operational_rules (
        id                          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id                   UUID,
        categoria                   VARCHAR(100),
        cidade                      VARCHAR(100),
        modelo_operacao             VARCHAR(20) NOT NULL DEFAULT 'PERCENTUAL',
        percentual_motorista        DECIMAL(5,2) NOT NULL DEFAULT 80,
        percentual_franquia         DECIMAL(5,2) NOT NULL DEFAULT 15,
        percentual_matriz           DECIMAL(5,2) NOT NULL DEFAULT 5,
        modo_saque                  VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
        limite_diario               DECIMAL(12,2),
        limite_semanal              DECIMAL(12,2),
        limite_mensal               DECIMAL(12,2),
        quantidade_maxima_saques    INT,
        horario_inicio_saque        VARCHAR(5),
        horario_fim_saque           VARCHAR(5),
        valor_minimo_aprovacao      DECIMAL(12,2),
        timing_repasse              VARCHAR(20) NOT NULL DEFAULT 'SEMANAL',
        bloqueio_sem_documento      BOOLEAN NOT NULL DEFAULT false,
        bloqueio_assinatura_vencida BOOLEAN NOT NULL DEFAULT false,
        bloqueio_diaria_atrasada    BOOLEAN NOT NULL DEFAULT false,
        bloqueio_conta_suspensa     BOOLEAN NOT NULL DEFAULT true,
        ativo                       BOOLEAN NOT NULL DEFAULT true,
        created_at                  TIMESTAMP NOT NULL DEFAULT now(),
        updated_at                  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX UQ_operational_rules_scope ON operational_rules (
        COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'),
        COALESCE(categoria, ''),
        COALESCE(cidade, '')
      );
      CREATE INDEX IDX_operational_rules_tenant_id ON operational_rules (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS operational_rules;`);
  }
}
