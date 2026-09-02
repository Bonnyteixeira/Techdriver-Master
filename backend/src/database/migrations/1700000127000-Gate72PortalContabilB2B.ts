import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 7.2 — Portal Contábil B2B: convites, solicitações, pacotes contábeis
//  versionados e exportações auditadas. Tudo aditivo — nada da 7.1 é tocado.
// ─────────────────────────────────────────────────────────────────────────────
export class Gate72PortalContabilB2B1700000127000 implements MigrationInterface {
  name = 'Gate72PortalContabilB2B1700000127000';

  async up(qr: QueryRunner): Promise<void> {
    // ── CTB-P2 · convites ───────────────────────────────────────────────────
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accounting_invite_status_enum') THEN
          CREATE TYPE accounting_invite_status_enum AS ENUM ('PENDENTE','ACEITO','RECUSADO','EXPIRADO','CANCELADO');
        END IF;
      END $$;
    `);
    await qr.query(`
      CREATE TABLE IF NOT EXISTS accounting_invites (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id uuid NOT NULL,
        cnpj_normalizado varchar NOT NULL,
        accounting_firm_id uuid NULL,
        email_convidado varchar NOT NULL,
        razao_social_sugerida varchar NULL,
        token_hash varchar NOT NULL,
        permissoes jsonb NOT NULL DEFAULT '{}',
        status accounting_invite_status_enum NOT NULL DEFAULT 'PENDENTE',
        expira_em timestamp NOT NULL,
        aceito_em timestamp NULL,
        aceito_por_user_id uuid NULL,
        criado_por_user_id uuid NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    // convite duplicado: no máximo 1 PENDENTE por (tenant, cnpj)
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_acc_invite_pendente
      ON accounting_invites (tenant_id, cnpj_normalizado) WHERE status = 'PENDENTE'`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_invite_token ON accounting_invites (token_hash)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_invite_tenant ON accounting_invites (tenant_id, status)`);

    // ── CTB-P3 · solicitações ──────────────────────────────────────────────
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accounting_request_status_enum') THEN
          CREATE TYPE accounting_request_status_enum AS ENUM
            ('OPEN','IN_PROGRESS','WAITING_FRANCHISE','ANSWERED','COMPLETED','CANCELLED');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accounting_request_priority_enum') THEN
          CREATE TYPE accounting_request_priority_enum AS ENUM ('BAIXA','NORMAL','ALTA','URGENTE');
        END IF;
      END $$;
    `);
    await qr.query(`
      CREATE TABLE IF NOT EXISTS accounting_requests (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id uuid NOT NULL,
        accounting_firm_id uuid NOT NULL,
        accounting_user_id uuid NOT NULL,
        assunto varchar NOT NULL,
        descricao text NOT NULL,
        periodo varchar NULL,
        prioridade accounting_request_priority_enum NOT NULL DEFAULT 'NORMAL',
        status accounting_request_status_enum NOT NULL DEFAULT 'OPEN',
        respondido_por_user_id uuid NULL,
        respondido_em timestamp NULL,
        concluido_em timestamp NULL,
        historico jsonb NOT NULL DEFAULT '[]',
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_req_tenant ON accounting_requests (tenant_id, status)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_req_firm ON accounting_requests (accounting_firm_id, tenant_id)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_req_user ON accounting_requests (accounting_user_id)`);

    // ── CTB-P3 · pacotes contábeis versionados ─────────────────────────────
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accounting_package_status_enum') THEN
          CREATE TYPE accounting_package_status_enum AS ENUM ('GERADO','DISPONIVEL','ARQUIVADO');
        END IF;
      END $$;
    `);
    await qr.query(`
      CREATE TABLE IF NOT EXISTS accounting_packages (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id uuid NOT NULL,
        accounting_firm_id uuid NOT NULL,
        accounting_user_id uuid NOT NULL,
        periodo varchar NOT NULL,
        regime varchar NOT NULL,
        versao int NOT NULL,
        conteudo jsonb NOT NULL,
        conteudo_hash char(64) NOT NULL,
        status accounting_package_status_enum NOT NULL DEFAULT 'DISPONIVEL',
        created_at timestamp NOT NULL DEFAULT now()
      )
    `);
    // uma versão por (escritório, franquia, período, regime, versão) — sem sobrescrita
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_acc_pkg_versao
      ON accounting_packages (accounting_firm_id, tenant_id, periodo, regime, versao)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_pkg_lookup
      ON accounting_packages (tenant_id, accounting_firm_id, periodo)`);

    // ── CTB-P4 · exportações auditadas + idempotentes ──────────────────────
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accounting_export_status_enum') THEN
          CREATE TYPE accounting_export_status_enum AS ENUM ('PENDENTE','PROCESSANDO','DISPONIVEL','ERRO');
        END IF;
      END $$;
    `);
    await qr.query(`
      CREATE TABLE IF NOT EXISTS accounting_exports (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id uuid NOT NULL,
        accounting_firm_id uuid NOT NULL,
        accounting_user_id uuid NOT NULL,
        modulo varchar NOT NULL,
        formato varchar NOT NULL,
        filtros jsonb NOT NULL DEFAULT '{}',
        idempotency_key varchar NOT NULL,
        status accounting_export_status_enum NOT NULL DEFAULT 'PENDENTE',
        linhas int NULL,
        arquivo text NULL,
        conteudo_hash char(64) NULL,
        erro text NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    // POSTs idênticos concorrentes colidem nessa chave → mesmo registro
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_acc_export_idem
      ON accounting_exports (accounting_user_id, idempotency_key)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_acc_export_tenant ON accounting_exports (tenant_id, status)`);

    // ── §56/§57 · integridade referencial de accounting_users ──────────────
    // um accounting_user não existe sem o escritório. Antes não havia FK, então
    // hard-delete de firma deixava a equipe (e os grants, via CASCADE deles)
    // órfã. Limpa os órfãos existentes e adiciona a FK CASCADE.
    await qr.query(`DELETE FROM accounting_user_grants g
      WHERE NOT EXISTS (SELECT 1 FROM accounting_users u WHERE u.id = g.accounting_user_id)`);
    await qr.query(`DELETE FROM accounting_users u
      WHERE NOT EXISTS (SELECT 1 FROM accounting_firms f WHERE f.id = u.escritorio_id)`);
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_accounting_users_escritorio') THEN
          ALTER TABLE accounting_users
            ADD CONSTRAINT fk_accounting_users_escritorio
            FOREIGN KEY (escritorio_id) REFERENCES accounting_firms(id) ON DELETE CASCADE;
        END IF;
      END $$;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE accounting_users DROP CONSTRAINT IF EXISTS fk_accounting_users_escritorio`);
    await qr.query(`DROP TABLE IF EXISTS accounting_exports`);
    await qr.query(`DROP TABLE IF EXISTS accounting_packages`);
    await qr.query(`DROP TABLE IF EXISTS accounting_requests`);
    await qr.query(`DROP TABLE IF EXISTS accounting_invites`);
    await qr.query(`DROP TYPE IF EXISTS accounting_export_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS accounting_package_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS accounting_request_priority_enum`);
    await qr.query(`DROP TYPE IF EXISTS accounting_request_status_enum`);
    await qr.query(`DROP TYPE IF EXISTS accounting_invite_status_enum`);
  }
}
