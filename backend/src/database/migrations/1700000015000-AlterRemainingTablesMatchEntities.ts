import { MigrationInterface, QueryRunner } from 'typeorm';

// Continuação de 1700000014000: reconcilia o schema de todas as demais tabelas cuja
// entidade divergiu da migration original (levantamento feito via script de comparação
// entidade x information_schema.columns — ver histórico do PR). Cada DROP foi conferido
// contra o código (grep em src/) antes de ser incluído, para não remover nada que algum
// serviço ainda leia via SQL bruto.
export class AlterRemainingTablesMatchEntities1700000015000 implements MigrationInterface {
  name = 'AlterRemainingTablesMatchEntities1700000015000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      -- ─── franchisee_royalties (era um modelo de "lançamento mensal"; a entidade atual
      -- é a configuração ativa de royalty por tenant, usada por FranchiseesController) ──
      ALTER TABLE franchisee_royalties
        DROP COLUMN IF EXISTS franchisee_id,
        DROP COLUMN IF EXISTS period_month,
        DROP COLUMN IF EXISTS period_year,
        DROP COLUMN IF EXISTS gross_revenue,
        DROP COLUMN IF EXISTS royalty_percent,
        DROP COLUMN IF EXISTS royalty_amount,
        DROP COLUMN IF EXISTS status,
        DROP COLUMN IF EXISTS due_date,
        DROP COLUMN IF EXISTS paid_at;

      CREATE TYPE franchisee_royalties_royalty_type_enum AS ENUM ('PERCENTUAL','FIXED','HYBRID');
      ALTER TABLE franchisee_royalties
        ADD COLUMN IF NOT EXISTS royalty_type franchisee_royalties_royalty_type_enum NOT NULL DEFAULT 'PERCENTUAL',
        ADD COLUMN IF NOT EXISTS percentual   DECIMAL(5,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS fixed_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS active       BOOLEAN NOT NULL DEFAULT true;

      -- ─── driver_billing_plans (migration antiga modelava "plano" com commission_percent
      -- fixo; a entidade atual é o modelo de cobrança do wizard de franquia) ───────────
      ALTER TABLE driver_billing_plans
        DROP COLUMN IF EXISTS plan_id,
        DROP COLUMN IF EXISTS commission_percent,
        DROP COLUMN IF EXISTS is_active;

      CREATE TYPE driver_billing_plans_billing_type_enum AS ENUM ('COMMISSION','DAILY_FEE','MONTHLY_SUBSCRIPTION','HYBRID');
      ALTER TABLE driver_billing_plans
        ADD COLUMN IF NOT EXISTS name         VARCHAR NOT NULL DEFAULT 'Padrão',
        ADD COLUMN IF NOT EXISTS billing_type driver_billing_plans_billing_type_enum NOT NULL DEFAULT 'COMMISSION',
        ADD COLUMN IF NOT EXISTS value        DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS active       BOOLEAN NOT NULL DEFAULT true;
      ALTER TABLE driver_billing_plans ALTER COLUMN name DROP DEFAULT;

      -- ─── cities ──────────────────────────────────────────────────────────────────
      ALTER TABLE cities
        DROP COLUMN IF EXISTS lat,
        DROP COLUMN IF EXISTS lng,
        DROP COLUMN IF EXISTS is_active;

      CREATE TYPE cities_city_type_enum AS ENUM ('PROPRIA','FRANQUIA','WHITE_LABEL');
      CREATE TYPE cities_status_enum AS ENUM ('ATIVA','INATIVA','ENCERRADA');
      ALTER TABLE cities
        ADD COLUMN IF NOT EXISTS city_type         cities_city_type_enum NOT NULL DEFAULT 'FRANQUIA',
        ADD COLUMN IF NOT EXISTS status             cities_status_enum NOT NULL DEFAULT 'ATIVA',
        ADD COLUMN IF NOT EXISTS radius_km          FLOAT NOT NULL DEFAULT 30,
        ADD COLUMN IF NOT EXISTS suspension_reason  VARCHAR,
        ADD COLUMN IF NOT EXISTS notes              VARCHAR,
        ADD COLUMN IF NOT EXISTS deleted_at         TIMESTAMP;

      -- ─── ai_logs ─────────────────────────────────────────────────────────────────
      ALTER TABLE ai_logs
        DROP COLUMN IF EXISTS type,
        DROP COLUMN IF EXISTS input,
        DROP COLUMN IF EXISTS output,
        DROP COLUMN IF EXISTS score,
        DROP COLUMN IF EXISTS action_taken;

      CREATE TYPE ai_logs_analysis_type_enum AS ENUM ('FRAUD_RISK','DYNAMIC_PRICING');
      ALTER TABLE ai_logs
        ADD COLUMN IF NOT EXISTS analysis_type ai_logs_analysis_type_enum NOT NULL DEFAULT 'FRAUD_RISK',
        ADD COLUMN IF NOT EXISTS entity_type   VARCHAR,
        ADD COLUMN IF NOT EXISTS entity_id     VARCHAR,
        ADD COLUMN IF NOT EXISTS result        JSON;
      ALTER TABLE ai_logs ALTER COLUMN analysis_type DROP DEFAULT;

      -- ─── audit_logs ──────────────────────────────────────────────────────────────
      ALTER TABLE audit_logs
        DROP COLUMN IF EXISTS old_value,
        DROP COLUMN IF EXISTS new_value,
        DROP COLUMN IF EXISTS user_agent,
        DROP COLUMN IF EXISTS ip_address,
        ADD COLUMN IF NOT EXISTS ip VARCHAR;

      -- ─── cupons ──────────────────────────────────────────────────────────────────
      ALTER TABLE cupons
        DROP COLUMN IF EXISTS code,
        DROP COLUMN IF EXISTS discount_type,
        DROP COLUMN IF EXISTS discount_value,
        DROP COLUMN IF EXISTS min_ride_value,
        DROP COLUMN IF EXISTS max_discount,
        DROP COLUMN IF EXISTS max_uses,
        DROP COLUMN IF EXISTS current_uses,
        DROP COLUMN IF EXISTS max_uses_per_user,
        DROP COLUMN IF EXISTS is_active,
        DROP COLUMN IF EXISTS expires_at;

      CREATE TYPE cupons_tipo_desconto_enum AS ENUM ('PERCENTUAL','VALOR_FIXO');
      CREATE TYPE cupons_status_enum AS ENUM ('ATIVO','INATIVO','EXPIRADO');
      ALTER TABLE cupons
        ADD COLUMN IF NOT EXISTS codigo                 VARCHAR NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS descricao               VARCHAR,
        ADD COLUMN IF NOT EXISTS tipo_desconto            cupons_tipo_desconto_enum NOT NULL DEFAULT 'PERCENTUAL',
        ADD COLUMN IF NOT EXISTS valor_desconto           DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS valor_minimo_corrida     DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS limite_uso_total         INTEGER,
        ADD COLUMN IF NOT EXISTS limite_uso_por_usuario   INTEGER NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS total_usado              INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS valido_de                TIMESTAMP,
        ADD COLUMN IF NOT EXISTS valido_ate               TIMESTAMP,
        ADD COLUMN IF NOT EXISTS cidade_id                UUID,
        ADD COLUMN IF NOT EXISTS categoria_id             UUID,
        ADD COLUMN IF NOT EXISTS status                   cupons_status_enum NOT NULL DEFAULT 'ATIVO';
      ALTER TABLE cupons ALTER COLUMN codigo DROP DEFAULT;
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_cupons_codigo" ON cupons(codigo);

      -- ─── consent_records ─────────────────────────────────────────────────────────
      ALTER TABLE consent_records
        DROP COLUMN IF EXISTS consent_type,
        DROP COLUMN IF EXISTS granted,
        DROP COLUMN IF EXISTS ip_address,
        ADD COLUMN IF NOT EXISTS term_version VARCHAR NOT NULL DEFAULT '1.0',
        ADD COLUMN IF NOT EXISTS ip           VARCHAR,
        ADD COLUMN IF NOT EXISTS consented_at TIMESTAMP NOT NULL DEFAULT now();
      ALTER TABLE consent_records ALTER COLUMN term_version DROP DEFAULT;
      ALTER TABLE consent_records ALTER COLUMN consented_at DROP DEFAULT;

      -- ─── lgpd_requests ───────────────────────────────────────────────────────────
      ALTER TABLE lgpd_requests
        DROP COLUMN IF EXISTS type,
        DROP COLUMN IF EXISTS status,
        DROP COLUMN IF EXISTS notes,
        DROP COLUMN IF EXISTS completed_at;

      DROP TYPE IF EXISTS lgpd_requests_status_enum;
      CREATE TYPE lgpd_requests_request_type_enum AS ENUM ('CONFIRMACAO','ACESSO','CORRECAO','PORTABILIDADE','REVOGACAO','EXCLUSAO','INFORMACOES');
      CREATE TYPE lgpd_requests_status_enum AS ENUM ('PENDENTE','EM_ANDAMENTO','CONCLUIDO','RECUSADO');
      ALTER TABLE lgpd_requests
        ADD COLUMN IF NOT EXISTS request_type    lgpd_requests_request_type_enum NOT NULL DEFAULT 'ACESSO',
        ADD COLUMN IF NOT EXISTS status           lgpd_requests_status_enum NOT NULL DEFAULT 'PENDENTE',
        ADD COLUMN IF NOT EXISTS description      VARCHAR,
        ADD COLUMN IF NOT EXISTS response_notes   VARCHAR,
        ADD COLUMN IF NOT EXISTS responded_at     TIMESTAMP,
        ADD COLUMN IF NOT EXISTS ip               VARCHAR;
      ALTER TABLE lgpd_requests ALTER COLUMN request_type DROP DEFAULT;

      -- ─── driver_documents ────────────────────────────────────────────────────────
      ALTER TABLE driver_documents RENAME COLUMN motorista_id TO driver_id;
      ALTER TABLE driver_documents RENAME COLUMN url TO file_url;
      ALTER TABLE driver_documents DROP COLUMN IF EXISTS rejection_reason;
      ALTER TABLE driver_documents DROP COLUMN type;
      ALTER TABLE driver_documents DROP COLUMN status;

      DROP TYPE IF EXISTS driver_documents_status_enum;
      CREATE TYPE driver_documents_document_type_enum AS ENUM ('CNH','RG','CPF','CRLV','COMPROVANTE_RESIDENCIA');
      CREATE TYPE driver_documents_status_enum AS ENUM ('PENDENTE','APROVADO','REJEITADO');
      ALTER TABLE driver_documents
        ADD COLUMN document_type driver_documents_document_type_enum NOT NULL DEFAULT 'CNH',
        ADD COLUMN status        driver_documents_status_enum NOT NULL DEFAULT 'PENDENTE';
      ALTER TABLE driver_documents ALTER COLUMN document_type DROP DEFAULT;

      -- ─── notifications ───────────────────────────────────────────────────────────
      ALTER TABLE notifications
        DROP COLUMN IF EXISTS user_type,
        DROP COLUMN IF EXISTS type,
        DROP COLUMN IF EXISTS data;

      CREATE TYPE notifications_channel_enum AS ENUM ('PUSH','EMAIL','SMS','IN_APP');
      ALTER TABLE notifications
        ADD COLUMN IF NOT EXISTS channel          notifications_channel_enum NOT NULL DEFAULT 'IN_APP',
        ADD COLUMN IF NOT EXISTS reference_id     VARCHAR,
        ADD COLUMN IF NOT EXISTS reference_type   VARCHAR;

      -- ─── pricing_rules ───────────────────────────────────────────────────────────
      ALTER TABLE pricing_rules
        DROP COLUMN IF EXISTS name,
        DROP COLUMN IF EXISTS type,
        DROP COLUMN IF EXISTS value,
        DROP COLUMN IF EXISTS night_surcharge_percent,
        DROP COLUMN IF EXISTS surge_multiplier,
        DROP COLUMN IF EXISTS booking_fee,
        DROP COLUMN IF EXISTS is_active,
        ADD COLUMN IF NOT EXISTS base_fare        DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS price_per_km     DECIMAL(10,4) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS price_per_minute DECIMAL(10,4) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS minimum_fare     DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS active           BOOLEAN NOT NULL DEFAULT true;

      -- ─── ratings ─────────────────────────────────────────────────────────────────
      ALTER TABLE ratings RENAME COLUMN rater_id TO from_user_id;
      ALTER TABLE ratings RENAME COLUMN rated_id TO to_user_id;
      ALTER TABLE ratings DROP COLUMN rater_type;

      CREATE TYPE ratings_target_enum AS ENUM ('DRIVER','PASSENGER');
      ALTER TABLE ratings ADD COLUMN target ratings_target_enum NOT NULL DEFAULT 'DRIVER';
      ALTER TABLE ratings ALTER COLUMN target DROP DEFAULT;

      -- ─── siem_events ─────────────────────────────────────────────────────────────
      ALTER TABLE siem_events
        DROP COLUMN IF EXISTS event_type,
        DROP COLUMN IF EXISTS description,
        DROP COLUMN IF EXISTS ip_address;

      CREATE TYPE siem_events_action_enum AS ENUM ('LOGIN_SUCCESS','LOGIN_FAILED','LOGOUT','MFA_SUCCESS','MFA_FAILED','PASSWORD_CHANGED','PASSWORD_RESET','PAYMENT_PROCESSED','PAYMENT_REFUNDED','ADMIN_ACTION','TENANT_SUSPENDED','TENANT_BLOCKED','SUSPICIOUS_ACTIVITY');
      ALTER TABLE siem_events
        ADD COLUMN IF NOT EXISTS action     siem_events_action_enum NOT NULL DEFAULT 'ADMIN_ACTION',
        ADD COLUMN IF NOT EXISTS ip         VARCHAR,
        ADD COLUMN IF NOT EXISTS user_agent VARCHAR;
      ALTER TABLE siem_events ALTER COLUMN action DROP DEFAULT;

      -- ─── tracking_locations (lat/lng -> latitude/longitude; tracking.service.ts foi
      -- ajustado junto para consultar os novos nomes) ────────────────────────────────
      ALTER TABLE tracking_locations
        DROP COLUMN IF EXISTS lat,
        DROP COLUMN IF EXISTS lng,
        DROP COLUMN IF EXISTS accuracy,
        ADD COLUMN IF NOT EXISTS latitude    DOUBLE PRECISION NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS longitude   DOUBLE PRECISION NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ NOT NULL DEFAULT now();
      ALTER TABLE tracking_locations ALTER COLUMN recorded_at DROP DEFAULT;

      -- ─── wallets ─────────────────────────────────────────────────────────────────
      ALTER TABLE wallets RENAME COLUMN blocked_balance TO balance_blocked;
      ALTER TABLE wallets DROP COLUMN IF EXISTS is_active;
      ALTER TABLE wallets DROP COLUMN owner_type;

      DROP TYPE IF EXISTS wallets_owner_type_enum;
      CREATE TYPE wallets_owner_type_enum AS ENUM ('DRIVER','TENANT');
      ALTER TABLE wallets
        ADD COLUMN owner_type wallets_owner_type_enum NOT NULL DEFAULT 'DRIVER',
        ADD COLUMN IF NOT EXISTS pix_key VARCHAR;
      ALTER TABLE wallets ALTER COLUMN owner_type DROP DEFAULT;
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_wallets_owner_id" ON wallets(owner_id);
    `);
  }

  async down(_qr: QueryRunner): Promise<void> {
    // Migration de correção de schema pré-existente — sem rollback automático (tabelas
    // ficam vazias em desenvolvimento; em caso de necessidade, restaurar via backup).
    throw new Error('Rollback não suportado para esta migration — restaure a partir de um backup se necessário.');
  }
}
