import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 6 — F-14 · Row-Level Security como rede de segurança do multi-tenant.
//
//  O isolamento hoje é 100% na aplicação (helper resolveTenantScope, cobertura
//  RBAC 100% em CI). RLS adiciona uma SEGUNDA camada no banco: mesmo que um bug
//  de escopo passe pela aplicação, o Postgres só devolve as linhas do tenant
//  corrente. O tenant corrente vem da GUC de sessão `app.current_tenant`, que o
//  RlsInterceptor seta por request a partir do JWT; papéis de Matriz setam
//  `app.bypass_rls = on` (operam a rede inteira).
//
//  ROLLOUT FASEADO (sem risco para o app rodando):
//    Fase A (esta migration): cria as policies, habilita RLS + FORCE nas
//      tabelas financeiras/auditoria, e deixa o papel `techdriver_app` com o
//      DEFAULT `app.bypass_rls = on` — RLS instalado mas INERTE.
//    Fase B (deploy do RlsInterceptor + DB_RLS_ENFORCED=true): o interceptor
//      passa a setar as GUCs por request.
//    Fase C (corte final, 1 comando): `ALTER ROLE techdriver_app RESET app.bypass_rls`
//      — a partir daí, uma request sem GUC não enxerga nada (fail-closed).
//
//  A migration só roda como o migrator (superuser), que SEMPRE bypassa RLS —
//  então habilitar RLS aqui nunca quebra as próprias migrations.
// ─────────────────────────────────────────────────────────────────────────────
const TENANT_TABLES = [
  'controladoria_lancamentos',
  'controladoria_periodos',
  'controladoria_centros_custo',
  'wallet_transactions',
  'wallets',
  'payments',
  'corridas',
  'audit_logs',
  'withdrawal_requests',
  'franchisee_royalties',
];

export class Gate6RowLevelSecurity1700000123000 implements MigrationInterface {
  name = 'Gate6RowLevelSecurity1700000123000';

  async up(qr: QueryRunner): Promise<void> {
    // função-helper: o tenant corrente da sessão (NULL se não setado)
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS uuid
      LANGUAGE sql STABLE AS $BODY$
        SELECT nullif(current_setting('app.current_tenant', true), '')::uuid
      $BODY$;
    `);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_rls_bypass() RETURNS boolean
      LANGUAGE sql STABLE AS $BODY$
        SELECT coalesce(current_setting('app.bypass_rls', true), 'off') = 'on'
      $BODY$;
    `);

    for (const t of TENANT_TABLES) {
      const exists = await qr.query(`SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=$1`, [t]);
      if (!exists.length) continue;
      const hasTenant = await qr.query(
        `SELECT 1 FROM information_schema.columns WHERE table_name=$1 AND column_name='tenant_id'`, [t]);
      if (!hasTenant.length) continue;

      await qr.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
      await qr.query(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
      await qr.query(`DROP POLICY IF EXISTS rls_tenant_isolation ON ${t}`);
      // tenant_id NULL = linha de REDE (consolidação Matriz) — visível só com bypass
      await qr.query(`
        CREATE POLICY rls_tenant_isolation ON ${t}
        USING (
          app_rls_bypass()
          OR (tenant_id IS NOT NULL AND tenant_id = app_current_tenant())
        )
        WITH CHECK (
          app_rls_bypass()
          OR (tenant_id IS NOT NULL AND tenant_id = app_current_tenant())
        )
      `);
    }

    // Fase A — RLS inerte: o papel de aplicação bypassa por default até o
    // RlsInterceptor estar validado em staging (Fase C remove esta linha).
    await qr.query(`
      DO $BODY$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='techdriver_app') THEN
          EXECUTE 'ALTER ROLE techdriver_app SET app.bypass_rls = ''on''';
        END IF;
      END $BODY$;
    `);
    await qr.query(`GRANT EXECUTE ON FUNCTION app_current_tenant() TO techdriver_app`);
    await qr.query(`GRANT EXECUTE ON FUNCTION app_rls_bypass() TO techdriver_app`);
  }

  async down(qr: QueryRunner): Promise<void> {
    for (const t of TENANT_TABLES) {
      const exists = await qr.query(`SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=$1`, [t]);
      if (!exists.length) continue;
      await qr.query(`DROP POLICY IF EXISTS rls_tenant_isolation ON ${t}`);
      await qr.query(`ALTER TABLE ${t} NO FORCE ROW LEVEL SECURITY`);
      await qr.query(`ALTER TABLE ${t} DISABLE ROW LEVEL SECURITY`);
    }
    await qr.query(`
      DO $BODY$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='techdriver_app') THEN
          EXECUTE 'ALTER ROLE techdriver_app RESET app.bypass_rls';
        END IF;
      END $BODY$;
    `);
    await qr.query(`DROP FUNCTION IF EXISTS app_current_tenant()`);
    await qr.query(`DROP FUNCTION IF EXISTS app_rls_bypass()`);
  }
}
