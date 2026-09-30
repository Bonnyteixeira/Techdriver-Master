import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C · Lote 0 — contexto declarado (ADR-0001, casos especiais).
//
//  Funções que as policies usam, além das da Fase A (app_current_tenant,
//  app_rls_bypass):
//    app_current_user / app_current_role   quem é o JWT (contador/posse)
//    app_grant_tenants                     franquias liberadas ao CONTADOR
//    app_owner_ids                         perfis (motorista/passageiro) do DRIVER/PASSENGER
//    app_rls_tenant_ok(t)                  o predicado ÚNICO de todas as policies
//    app_rls_posse_ok(dono, papel)         a policy restritiva de posse: o papel dono
//                                          (DRIVER/PASSENGER) só vê o próprio perfil;
//                                          o outro papel da corrida segue no escopo do tenant
//    app_contador_tenants(user)            SECURITY DEFINER — os grants do portal
//                                          (mesma cadeia de assertPortalAccess),
//                                          calculados pelo BANCO, não pela app
//    app_perfil_do_usuario(user, papel)    SECURITY DEFINER — motorista/passageiro do usuário
//
//  E reaplica as 10 tabelas da Fase B com o predicado único (o CONTADOR passa a
//  ler, pelo banco, só as franquias que os grants liberam — o portal lê
//  controladoria/pagamentos delas).
//
//  Nada muda para quem não declara contexto: o papel `techdriver_app` continua
//  com `app.bypass_rls = on` até o corte.
// ─────────────────────────────────────────────────────────────────────────────
export const FASE_B: PoliticaTabela[] = [
  'controladoria_lancamentos', 'controladoria_periodos', 'controladoria_centros_custo',
  'wallet_transactions', 'wallets', 'payments', 'corridas', 'audit_logs',
  'withdrawal_requests', 'franchisee_royalties',
].map((tabela) => ({ tabela }));

export class RlsFaseCContextoDeclarado1700000178000 implements MigrationInterface {
  name = 'RlsFaseCContextoDeclarado1700000178000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_uuid_ou_nulo(t text) RETURNS uuid
      LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $F$
        SELECT CASE WHEN t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN t::uuid END
      $F$`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_current_user() RETURNS uuid
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT app_uuid_ou_nulo(current_setting('app.current_user', true))
      $F$`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_current_role() RETURNS text
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT coalesce(current_setting('app.current_role', true), '')
      $F$`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_grant_tenants() RETURNS uuid[]
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT string_to_array(nullif(current_setting('app.grant_tenants', true), ''), ',')::uuid[]
      $F$`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_owner_ids() RETURNS uuid[]
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT coalesce(string_to_array(nullif(current_setting('app.current_owner', true), ''), ',')::uuid[], '{}'::uuid[])
      $F$`);
    // O predicado único. SQL simples (inlinável): `tenant_id = app_current_tenant()`
    // continua usando o índice por tenant_id.
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_rls_tenant_ok(t uuid) RETURNS boolean
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT app_rls_bypass()
            OR (t IS NOT NULL AND (t = app_current_tenant() OR t = ANY (app_grant_tenants())))
      $F$`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_rls_posse_ok(dono uuid, papel_dono text) RETURNS boolean
      LANGUAGE sql STABLE PARALLEL SAFE AS $F$
        SELECT app_current_role() <> papel_dono OR dono = ANY (app_owner_ids())
      $F$`);

    // SECURITY DEFINER: roda como o dono (migrator), então lê os grants/perfis
    // sem depender das policies — e só devolve o que a cadeia de autorização
    // do portal (accounting-portal.service assertPortalAccess) libera.
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_contador_tenants(p_user text) RETURNS text
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $F$
        SELECT coalesce(string_agg(DISTINCT g.tenant_id::text, ','), '')
          FROM accounting_users au
          JOIN accounting_firms f ON f.id = au.escritorio_id AND f.status NOT IN ('REVOGADO', 'INATIVO')
          JOIN accounting_firm_tenants r ON r.accounting_firm_id = f.id AND r.status = 'ATIVO'
          JOIN accounting_user_grants g ON g.accounting_user_id = au.id AND g.tenant_id = r.tenant_id
         WHERE au.user_id = app_uuid_ou_nulo(p_user) AND au.status = 'ATIVO'
      $F$`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION app_perfil_do_usuario(p_user text, p_papel text) RETURNS text
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $F$
        SELECT coalesce(string_agg(id::text, ','), '') FROM (
          SELECT id FROM motoristas  WHERE p_papel = 'DRIVER'    AND user_id = app_uuid_ou_nulo(p_user)
          UNION ALL
          SELECT id FROM passageiros WHERE p_papel = 'PASSENGER' AND user_id = app_uuid_ou_nulo(p_user)
        ) perfis
      $F$`);

    for (const f of ['app_contador_tenants(text)', 'app_perfil_do_usuario(text, text)']) {
      await qr.query(`REVOKE ALL ON FUNCTION ${f} FROM PUBLIC`);
    }
    await qr.query(`
      DO $B$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'techdriver_app') THEN
          GRANT EXECUTE ON FUNCTION app_uuid_ou_nulo(text), app_current_user(), app_current_role(), app_grant_tenants(),
            app_owner_ids(), app_rls_tenant_ok(uuid), app_rls_posse_ok(uuid, text),
            app_contador_tenants(text), app_perfil_do_usuario(text, text) TO techdriver_app;
        END IF;
      END $B$`);

    await aplicarPoliticas(qr, FASE_B);
  }

  async down(qr: QueryRunner): Promise<void> {
    // Volta as 10 tabelas à policy da Fase A/B (só tenant, sem grants).
    for (const { tabela } of FASE_B) {
      await qr.query(`DROP POLICY IF EXISTS rls_posse ON ${tabela}`);
      await qr.query(`DROP POLICY IF EXISTS rls_catalogo_leitura ON ${tabela}`);
      await qr.query(`DROP POLICY IF EXISTS rls_tenant_isolation ON ${tabela}`);
      await qr.query(`
        CREATE POLICY rls_tenant_isolation ON ${tabela}
        USING (app_rls_bypass() OR (tenant_id IS NOT NULL AND tenant_id = app_current_tenant()))
        WITH CHECK (app_rls_bypass() OR (tenant_id IS NOT NULL AND tenant_id = app_current_tenant()))`);
    }
    for (const f of [
      'app_perfil_do_usuario(text, text)', 'app_contador_tenants(text)', 'app_rls_posse_ok(uuid, text)',
      'app_rls_tenant_ok(uuid)', 'app_owner_ids()', 'app_grant_tenants()', 'app_current_role()',
      'app_current_user()', 'app_uuid_ou_nulo(text)',
    ]) await qr.query(`DROP FUNCTION IF EXISTS ${f}`);
  }
}
