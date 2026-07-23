import { MigrationInterface, QueryRunner } from 'typeorm';

// Suporte ao wizard completo de cadastro de franquia (doc/FRANCHISE_OPERATION_MANUAL.md
// e doc/MASTER_MODULES_SPECIFICATION.md): responsável legal, endereço estruturado,
// módulos/permissões liberados por tenant, contrato comercial completo (setup/mensalidade/
// prazo/renovação) e o segundo valor + configuração de pagamento dos planos de cobrança
// de motorista (modelo Híbrido).
export class AlterFranchiseWizardFields1700000012000 implements MigrationInterface {
  name = 'AlterFranchiseWizardFields1700000012000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE tenants
        ADD COLUMN IF NOT EXISTS legal_name              VARCHAR(160),
        ADD COLUMN IF NOT EXISTS state_registration       VARCHAR(30),
        ADD COLUMN IF NOT EXISTS municipal_registration   VARCHAR(30),
        ADD COLUMN IF NOT EXISTS legal_rep_name           VARCHAR(160),
        ADD COLUMN IF NOT EXISTS legal_rep_cpf            VARCHAR(20),
        ADD COLUMN IF NOT EXISTS legal_rep_rg             VARCHAR(20),
        ADD COLUMN IF NOT EXISTS legal_rep_email          VARCHAR(160),
        ADD COLUMN IF NOT EXISTS legal_rep_phone          VARCHAR(20),
        ADD COLUMN IF NOT EXISTS zip_code                 VARCHAR(9),
        ADD COLUMN IF NOT EXISTS address_number           VARCHAR(20),
        ADD COLUMN IF NOT EXISTS address_complement       VARCHAR(80),
        ADD COLUMN IF NOT EXISTS neighborhood             VARCHAR(120),
        ADD COLUMN IF NOT EXISTS enabled_modules          JSONB DEFAULT '{}';

      ALTER TABLE franchisee_royalties
        ADD COLUMN IF NOT EXISTS setup_fee       DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS monthly_fee     DECIMAL(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS contract_term   VARCHAR(60),
        ADD COLUMN IF NOT EXISTS start_date      DATE,
        ADD COLUMN IF NOT EXISTS renewal_date    DATE,
        ADD COLUMN IF NOT EXISTS auto_renew      BOOLEAN NOT NULL DEFAULT false;

      ALTER TABLE driver_billing_plans
        ADD COLUMN IF NOT EXISTS secondary_value DECIMAL(10,2),
        ADD COLUMN IF NOT EXISTS payment_config  JSONB;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE driver_billing_plans
        DROP COLUMN IF EXISTS secondary_value,
        DROP COLUMN IF EXISTS payment_config;

      ALTER TABLE franchisee_royalties
        DROP COLUMN IF EXISTS setup_fee,
        DROP COLUMN IF EXISTS monthly_fee,
        DROP COLUMN IF EXISTS contract_term,
        DROP COLUMN IF EXISTS start_date,
        DROP COLUMN IF EXISTS renewal_date,
        DROP COLUMN IF EXISTS auto_renew;

      ALTER TABLE tenants
        DROP COLUMN IF EXISTS legal_name,
        DROP COLUMN IF EXISTS state_registration,
        DROP COLUMN IF EXISTS municipal_registration,
        DROP COLUMN IF EXISTS legal_rep_name,
        DROP COLUMN IF EXISTS legal_rep_cpf,
        DROP COLUMN IF EXISTS legal_rep_rg,
        DROP COLUMN IF EXISTS legal_rep_email,
        DROP COLUMN IF EXISTS legal_rep_phone,
        DROP COLUMN IF EXISTS zip_code,
        DROP COLUMN IF EXISTS address_number,
        DROP COLUMN IF EXISTS address_complement,
        DROP COLUMN IF EXISTS neighborhood,
        DROP COLUMN IF EXISTS enabled_modules;
    `);
  }
}
