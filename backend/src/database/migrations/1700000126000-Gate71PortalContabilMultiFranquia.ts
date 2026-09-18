import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 7.1 — Portal Contábil Multi-Franquia. REESTRUTURAÇÃO:
//  antes `accounting_firms` era pensado como filho de um tenant (1 linha por
//  franquia, mesmo CNPJ repetido). Agora:
//
//    ACCOUNTING_FIRM (identidade própria, CNPJ único)
//        │ 1:N
//        ▼
//    ACCOUNTING_FIRM_TENANTS   (a relação franquia ↔ escritório — status e
//        │                      permissões INDEPENDENTES por franquia)
//        ▼
//    TENANT
//
//    ACCOUNTING_USERS.user_id  → cada usuário do escritório tem SEU login (CONTADOR)
//    ACCOUNTING_USER_GRANTS     → quais franquias esse usuário acessa + perms
//
//  Aditivo: as colunas/tabelas antigas continuam; a migração de dados converte
//  cada `accounting_firms` com tenant_id numa relação, deduplicando por CNPJ.
// ─────────────────────────────────────────────────────────────────────────────
export class Gate71PortalContabilMultiFranquia1700000126000 implements MigrationInterface {
  name = 'Gate71PortalContabilMultiFranquia1700000126000';

  async up(qr: QueryRunner): Promise<void> {
    // enum de status da relação
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'accounting_firm_tenant_status_enum') THEN
          CREATE TYPE accounting_firm_tenant_status_enum AS ENUM ('CONVITE_ENVIADO','ATIVO','SUSPENSO','REVOGADO');
        END IF;
      END $$;
    `);

    // ── relação franquia ↔ escritório ────────────────────────────────────
    await qr.query(`
      CREATE TABLE IF NOT EXISTS accounting_firm_tenants (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        accounting_firm_id uuid NOT NULL REFERENCES accounting_firms(id) ON DELETE CASCADE,
        tenant_id uuid NOT NULL,
        status accounting_firm_tenant_status_enum NOT NULL DEFAULT 'ATIVO',
        permissoes jsonb NOT NULL DEFAULT '{}',
        convidado_em timestamp NULL,
        ativo_em timestamp NULL,
        revogado_em timestamp NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_aft_firm_tenant ON accounting_firm_tenants (accounting_firm_id, tenant_id)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_aft_tenant ON accounting_firm_tenants (tenant_id, status)`);

    // ── login por usuário do escritório + grants por franquia ────────────
    await qr.query(`ALTER TABLE accounting_users ADD COLUMN IF NOT EXISTS user_id uuid NULL`);
    await qr.query(`
      CREATE TABLE IF NOT EXISTS accounting_user_grants (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        accounting_user_id uuid NOT NULL REFERENCES accounting_users(id) ON DELETE CASCADE,
        tenant_id uuid NOT NULL,
        permissoes jsonb NOT NULL DEFAULT '{}',
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_aug_user_tenant ON accounting_user_grants (accounting_user_id, tenant_id)`);

    // ── CNPJ único por escritório (dedup) ────────────────────────────────
    // normaliza o CNPJ (só dígitos) antes de aplicar a unicidade
    await qr.query(`UPDATE accounting_firms SET cnpj = regexp_replace(cnpj, '\\D', '', 'g') WHERE cnpj ~ '\\D'`);

    // ── migração de dados: cada firm(tenant_id) vira relação; dedup por CNPJ ──
    await qr.query(`
      DO $$
      DECLARE r record; firm_canonico uuid; acc_user_id uuid;
      BEGIN
        FOR r IN SELECT * FROM accounting_firms WHERE tenant_id IS NOT NULL ORDER BY created_at ASC LOOP
          SELECT id INTO firm_canonico FROM accounting_firms
            WHERE regexp_replace(cnpj,'\\D','','g') = regexp_replace(r.cnpj,'\\D','','g')
            ORDER BY created_at ASC LIMIT 1;

          INSERT INTO accounting_firm_tenants (accounting_firm_id, tenant_id, status, permissoes, ativo_em)
          VALUES (firm_canonico, r.tenant_id,
                  (CASE r.status::text WHEN 'ATIVO' THEN 'ATIVO' WHEN 'SUSPENSO' THEN 'SUSPENSO'
                        WHEN 'REVOGADO' THEN 'REVOGADO' ELSE 'SUSPENSO' END)::accounting_firm_tenant_status_enum,
                  COALESCE(r.permissoes, '{}'::jsonb), now())
          ON CONFLICT (accounting_firm_id, tenant_id) DO NOTHING;

          IF r.user_id IS NOT NULL THEN
            INSERT INTO accounting_users (id, tenant_id, escritorio_id, nome, cargo, email, status, user_id, created_at)
            VALUES (uuid_generate_v4(), NULL, firm_canonico, COALESCE(r.responsavel_nome, r.nome_fantasia),
                    r.perfil_acesso, COALESCE(r.email_acesso, r.email_principal), 'ATIVO', r.user_id, now())
            RETURNING id INTO acc_user_id;
            INSERT INTO accounting_user_grants (accounting_user_id, tenant_id, permissoes)
            VALUES (acc_user_id, r.tenant_id, COALESCE(r.permissoes, '{}'::jsonb))
            ON CONFLICT (accounting_user_id, tenant_id) DO NOTHING;
          END IF;
        END LOOP;

        DELETE FROM accounting_firms a
        WHERE a.id <> (SELECT id FROM accounting_firms b
                       WHERE regexp_replace(b.cnpj,'\\D','','g') = regexp_replace(a.cnpj,'\\D','','g')
                       ORDER BY b.created_at ASC LIMIT 1);
      END $$;
    `);

    // escritório agora é entidade GLOBAL — tenant_id vira só "quem cadastrou 1º"
    await qr.query(`COMMENT ON COLUMN accounting_firms.tenant_id IS 'GATE 7.1: informativo (franquia que cadastrou primeiro). A relação real está em accounting_firm_tenants.'`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_accounting_firms_cnpj ON accounting_firms (regexp_replace(cnpj,'\\D','','g'))`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_accounting_firms_cnpj`);
    await qr.query(`DROP TABLE IF EXISTS accounting_user_grants`);
    await qr.query(`ALTER TABLE accounting_users DROP COLUMN IF EXISTS user_id`);
    await qr.query(`DROP TABLE IF EXISTS accounting_firm_tenants`);
    await qr.query(`DROP TYPE IF EXISTS accounting_firm_tenant_status_enum`);
  }
}
