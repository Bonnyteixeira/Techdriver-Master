import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Marketing & Promoções — terceiro dos 5 domínios que o Analytics
// precisava mas não tinham entidade própria. Cupons continua real e
// separado (backend/src/cupons) — não recriado aqui.
export class CreateMarketingTables1700000020000 implements MigrationInterface {
  name = 'CreateMarketingTables1700000020000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE marketing_campaigns_tipo_enum AS ENUM ('AQUISICAO','RETENCAO','REATIVACAO','SAZONAL','INSTITUCIONAL','MOTORISTAS','PASSAGEIROS');
      CREATE TYPE marketing_campaigns_publico_enum AS ENUM ('TODOS','NOVOS_USUARIOS','USUARIOS_INATIVOS','PASSAGEIROS','MOTORISTAS','CATEGORIA_ESPECIFICA');
      CREATE TYPE marketing_campaigns_status_enum AS ENUM ('RASCUNHO','ATIVA','PAUSADA','ENCERRADA');
      CREATE TABLE marketing_campaigns (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id       UUID NOT NULL,
        nome            VARCHAR(160) NOT NULL,
        codigo_interno  VARCHAR(60),
        descricao       TEXT,
        objetivo        TEXT,
        data_inicial    DATE NOT NULL,
        data_final      DATE NOT NULL,
        tipo            marketing_campaigns_tipo_enum NOT NULL,
        publico         marketing_campaigns_publico_enum NOT NULL DEFAULT 'TODOS',
        status          marketing_campaigns_status_enum NOT NULL DEFAULT 'RASCUNHO',
        receita_gerada  DECIMAL(12,2) NOT NULL DEFAULT 0,
        conversoes      INT NOT NULL DEFAULT 0,
        created_at      TIMESTAMP NOT NULL DEFAULT now(),
        updated_at      TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_campaigns_tenant_id ON marketing_campaigns (tenant_id);

      CREATE TYPE marketing_value_type_enum AS ENUM ('PERCENTUAL','VALOR_FIXO');
      CREATE TABLE marketing_cashbacks (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id          UUID NOT NULL,
        nome               VARCHAR(160) NOT NULL,
        descricao          TEXT,
        tipo               marketing_value_type_enum NOT NULL,
        valor              DECIMAL(10,2) NOT NULL,
        valor_maximo       DECIMAL(10,2),
        quantidade_maxima  INT,
        valido_de          DATE NOT NULL,
        valido_ate         DATE NOT NULL,
        valor_gerado       DECIMAL(12,2) NOT NULL DEFAULT 0,
        valor_utilizado    DECIMAL(12,2) NOT NULL DEFAULT 0,
        ativo              BOOLEAN NOT NULL DEFAULT true,
        created_at         TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_cashbacks_tenant_id ON marketing_cashbacks (tenant_id);

      CREATE TABLE marketing_loyalty_programs (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NOT NULL,
        nome        VARCHAR(160) NOT NULL,
        niveis      JSONB NOT NULL DEFAULT '[]',
        ativo       BOOLEAN NOT NULL DEFAULT true,
        created_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_loyalty_programs_tenant_id ON marketing_loyalty_programs (tenant_id);

      CREATE TYPE marketing_referral_type_enum AS ENUM ('PASSAGEIRO_PASSAGEIRO','MOTORISTA_MOTORISTA','FRANQUIA_FRANQUIA');
      CREATE TYPE marketing_referral_reward_enum AS ENUM ('CUPOM','CASHBACK','BONUS_FINANCEIRO');
      CREATE TYPE marketing_referral_rule_enum AS ENUM ('CADASTRO','PRIMEIRA_CORRIDA','QUANTIDADE_CORRIDAS','PERIODO_MINIMO');
      CREATE TABLE marketing_referral_programs (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NOT NULL,
        nome              VARCHAR(160) NOT NULL,
        tipo              marketing_referral_type_enum NOT NULL,
        recompensa_tipo   marketing_referral_reward_enum NOT NULL,
        recompensa_valor  DECIMAL(10,2) NOT NULL DEFAULT 0,
        regra             marketing_referral_rule_enum NOT NULL,
        regra_valor       INT,
        ativo             BOOLEAN NOT NULL DEFAULT true,
        created_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_referral_programs_tenant_id ON marketing_referral_programs (tenant_id);

      CREATE TYPE marketing_promotion_trigger_enum AS ENUM ('SEM_CORRIDA_7D','SEM_CORRIDA_15D','SEM_CORRIDA_30D','ANIVERSARIO','PRIMEIRA_CORRIDA','META_CORRIDAS');
      CREATE TYPE marketing_promotion_action_enum AS ENUM ('ENVIAR_CUPOM','ENVIAR_CASHBACK','ENVIAR_BENEFICIO','ENVIAR_PUSH','ENVIAR_WHATSAPP');
      CREATE TABLE marketing_auto_promotions (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        nome          VARCHAR(160) NOT NULL,
        gatilho       marketing_promotion_trigger_enum NOT NULL,
        acao          marketing_promotion_action_enum NOT NULL,
        detalhe_acao  TEXT,
        ativo         BOOLEAN NOT NULL DEFAULT true,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_auto_promotions_tenant_id ON marketing_auto_promotions (tenant_id);

      CREATE TYPE marketing_driver_bonus_goal_enum AS ENUM ('META_CORRIDAS','META_FATURAMENTO','META_HORAS_ONLINE');
      CREATE TABLE marketing_driver_bonuses (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NOT NULL,
        nome              VARCHAR(160) NOT NULL,
        meta_tipo         marketing_driver_bonus_goal_enum NOT NULL,
        meta_valor        DECIMAL(10,2) NOT NULL,
        recompensa_valor  DECIMAL(10,2) NOT NULL,
        periodo_inicio    DATE NOT NULL,
        periodo_fim       DATE NOT NULL,
        ativo             BOOLEAN NOT NULL DEFAULT true,
        created_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_driver_bonuses_tenant_id ON marketing_driver_bonuses (tenant_id);

      CREATE TABLE marketing_segments (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NOT NULL,
        nome        VARCHAR(160) NOT NULL,
        filtros     JSONB NOT NULL,
        created_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_segments_tenant_id ON marketing_segments (tenant_id);

      CREATE TYPE marketing_calendar_event_type_enum AS ENUM ('BLACK_FRIDAY','NATAL','ANO_NOVO','DIA_DAS_MAES','DIA_DOS_PAIS','ANIVERSARIO_CIDADE','CAMPANHA_FRANQUIA','OUTRO');
      CREATE TYPE marketing_calendar_event_status_enum AS ENUM ('PLANEJADO','ATIVO','ENCERRADO');
      CREATE TABLE marketing_calendar_events (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id   UUID NOT NULL,
        titulo      VARCHAR(160) NOT NULL,
        tipo        marketing_calendar_event_type_enum NOT NULL,
        data        DATE NOT NULL,
        descricao   TEXT,
        status      marketing_calendar_event_status_enum NOT NULL DEFAULT 'PLANEJADO',
        created_at  TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_marketing_calendar_events_tenant_id ON marketing_calendar_events (tenant_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS marketing_calendar_events;
      DROP TYPE IF EXISTS marketing_calendar_event_status_enum;
      DROP TYPE IF EXISTS marketing_calendar_event_type_enum;
      DROP TABLE IF EXISTS marketing_segments;
      DROP TABLE IF EXISTS marketing_driver_bonuses;
      DROP TYPE IF EXISTS marketing_driver_bonus_goal_enum;
      DROP TABLE IF EXISTS marketing_auto_promotions;
      DROP TYPE IF EXISTS marketing_promotion_action_enum;
      DROP TYPE IF EXISTS marketing_promotion_trigger_enum;
      DROP TABLE IF EXISTS marketing_referral_programs;
      DROP TYPE IF EXISTS marketing_referral_rule_enum;
      DROP TYPE IF EXISTS marketing_referral_reward_enum;
      DROP TYPE IF EXISTS marketing_referral_type_enum;
      DROP TABLE IF EXISTS marketing_loyalty_programs;
      DROP TABLE IF EXISTS marketing_cashbacks;
      DROP TYPE IF EXISTS marketing_value_type_enum;
      DROP TABLE IF EXISTS marketing_campaigns;
      DROP TYPE IF EXISTS marketing_campaigns_status_enum;
      DROP TYPE IF EXISTS marketing_campaigns_publico_enum;
      DROP TYPE IF EXISTS marketing_campaigns_tipo_enum;
    `);
  }
}
