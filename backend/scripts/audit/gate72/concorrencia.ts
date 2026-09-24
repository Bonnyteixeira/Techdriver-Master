/* eslint-disable no-console */
/**
 * GATE 7.2 — Concorrência REAL contra API + Postgres (§53/§54/§79).
 *
 *  1. Duplo aceite do MESMO convite (N requests concorrentes) → 1 relação, 1 grant
 *  2. Exportações idênticas concorrentes (N) → 1 único registro (uq idempotency)
 *  3. Geração concorrente de pacote (N) → sem versões duplicadas na mesma (periodo,regime)
 *  4. Convite duplicado concorrente (N POSTs) → no máx. 1 PENDENTE
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate72/concorrencia.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const N = 8;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const A = randomUUID(), adminId = randomUUID(), joaoId = randomUUID();
  const eAdmin = `g72c-a-${A.slice(0, 8)}@x.test`, eJoao = `joao-c-${joaoId.slice(0, 8)}@abc.test`;
  const CNPJ = '11444777000161';
  const PW = 'G72Conc!2026';
  const perm = { controladoria: { view: true }, pacotes: { view: true, create: true }, exportacoes: { view: true, create: true, download: true } };

  const login = async (email: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,'TechDriver Catanduva',$2,'c@x.test','ATIVO',$3,'SP',now(),now())`, [A, `g72c-${A.slice(0, 8)}`, `G72C-${A.slice(0, 8)}`]);
    const hA = await argon2.hash(PW, { type: argon2.argon2id }); const hJ = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'Adm',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [adminId, A, eAdmin, hA]);
    await db.query(`INSERT INTO users (id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,'Joao',$2,$3,'CONTADOR','ATIVO',false,now(),now())`, [joaoId, eJoao, hJ]);
    const tA = await login(eAdmin); const tJoao = await login(eJoao);
    if (!tA || !tJoao) throw new Error('sem token');

    // ── 4 · convite duplicado concorrente ──────────────────────────────
    const convs = await Promise.all(Array.from({ length: N }, () =>
      post(`/accounting/convites?tenantId=${A}`, tA, { cnpj: CNPJ, emailConvidado: eJoao, permissoes: perm })));
    const criados = convs.filter((c) => c.status === 201).length;
    const [{ count: pend }] = await db.query(`SELECT count(*)::int FROM accounting_invites WHERE tenant_id=$1 AND status='PENDENTE'`, [A]);
    R[`§9/§53: ${N} convites concorrentes (mesmo CNPJ) → 1 PENDENTE (criados 201=${criados})`] = pend === 1;
    const token = convs.find((c) => c.status === 201)?.body?.data?.token;

    // ── 1 · duplo aceite do mesmo convite ─────────────────────────────
    const aceites = await Promise.all(Array.from({ length: N }, () =>
      post(`/accounting/portal/convites/aceitar`, tJoao, { token })));
    const ok201 = aceites.filter((a) => a.status === 201).length;
    const [{ count: rels }] = await db.query(`SELECT count(*)::int FROM accounting_firm_tenants WHERE tenant_id=$1`, [A]);
    const [{ count: grants }] = await db.query(`SELECT count(*)::int FROM accounting_user_grants WHERE tenant_id=$1`, [A]);
    const [{ count: firms }] = await db.query(`SELECT count(*)::int FROM accounting_firms WHERE regexp_replace(cnpj,'\\D','','g')=$1`, [CNPJ]);
    R[`§53/§54: ${N} aceites concorrentes do mesmo convite → 1 relação, 1 grant, 1 firma (aceitos 201=${ok201})`] = rels === 1 && grants === 1 && firms === 1;
    const [{ count: aceitos }] = await db.query(`SELECT count(*)::int FROM accounting_invites WHERE token_hash = encode(digest($1,'sha256'),'hex') AND status='ACEITO'`, [token]);
    R['§10: o convite fica exatamente 1x ACEITO'] = aceitos === 1;

    // ── 2 · exportações idênticas concorrentes ────────────────────────
    const exps = await Promise.all(Array.from({ length: N }, () =>
      post(`/accounting/portal/exportacoes?tenantId=${A}`, tJoao, { modulo: 'dre', formato: 'CSV', filtros: { ano: 2026, mes: 7, regime: 'competencia' } })));
    const ids = new Set(exps.filter((e) => e.status === 201).map((e) => e.body?.data?.id));
    const [{ count: expRows }] = await db.query(`SELECT count(*)::int FROM accounting_exports WHERE tenant_id=$1`, [A]);
    R[`§19/§53: ${N} exportações idênticas concorrentes → 1 registro (ids distintos=${ids.size}, linhas na tabela=${expRows})`] = ids.size === 1 && expRows === 1;

    // ── 3 · geração concorrente de pacote ─────────────────────────────
    const pkgs = await Promise.all(Array.from({ length: N }, () =>
      post(`/accounting/portal/pacotes?tenantId=${A}`, tJoao, { ano: 2026, mes: 7, regime: 'competencia' })));
    const pkOk = pkgs.filter((p) => p.status === 201).length;
    const [{ count: pkRows }] = await db.query(`SELECT count(*)::int FROM accounting_packages WHERE tenant_id=$1 AND periodo='2026-07' AND regime='competencia'`, [A]);
    const [{ maxv }] = await db.query(`SELECT COALESCE(max(versao),0) maxv FROM accounting_packages WHERE tenant_id=$1 AND periodo='2026-07'`, [A]);
    R[`§53/§54: ${N} gerações concorrentes de pacote (mesmo período) → sem versão duplicada (linhas=${pkRows}, maxVersao=${maxv}, 201=${pkOk})`] = Number(pkRows) === Number(maxv) && Number(pkRows) >= 1;

    console.log(`\n${'═'.repeat(80)}\n  GATE 7.2 · PORTAL CONTÁBIL B2B — CONCORRÊNCIA REAL (N=${N})\n${'═'.repeat(80)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(80));
    console.log(`  ${all ? '🟢 SEM RACE CONDITION · SEM DUPLICIDADE · SEM ESTADO IMPOSSÍVEL' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const tbl of ['accounting_exports', 'accounting_packages', 'accounting_requests', 'accounting_invites', 'accounting_user_grants', 'accounting_firm_tenants', 'audit_logs']) {
      await db.query(`DELETE FROM ${tbl} WHERE tenant_id=$1`, [A]).catch(() => {});
    }
    await db.query(`DELETE FROM accounting_users WHERE user_id=$1`, [joaoId]).catch(() => {});
    await db.query(`DELETE FROM accounting_firms WHERE regexp_replace(cnpj,'\\D','','g')=$1`, [CNPJ]).catch(() => {});
    await db.query(`DELETE FROM users WHERE id IN ($1,$2)`, [adminId, joaoId]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [A]).catch(() => {});
    console.log('[cleanup] cenário de concorrência Gate 7.2 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
