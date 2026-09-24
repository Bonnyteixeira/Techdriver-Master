/* eslint-disable no-console */
/**
 * GATE 4 — Chaos de BACKEND REAL via HTTP (prompt §19, resposta explícita ao
 * pedido "NÃO aceitar apenas equivalência — executar realmente docker restart
 * backend durante um fechamento HTTP").
 *
 * Sobe um tenant + um TENANT_ADMIN sem MFA, faz login real na API, dispara N
 * POST /controladoria/periodos/fechar concorrentes e, no meio do voo,
 * `docker restart techdriver_backend`. Depois:
 *   - espera o backend voltar healthy;
 *   - faz retry dos fechamentos;
 *   - confere no Postgres: 1 período, 1 FECHADO, 1 snapshot, 0 órfão,
 *     0 EM_FECHAMENTO preso;
 *   - recomputa a DRE via HTTP e confere que bate com o snapshot.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/gate4-http-restart.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import { execSync } from 'child_process';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const ANO = 2026, MES = 2;
const PW = 'Gate4Http!2026';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const near = (a: number, b: number, t = 0.01) => Math.abs(Number(a) - Number(b)) <= t;

async function waitHealthy(tries = 120) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${API.replace(/\/api\/v1$/, '')}/api/v1/health`, { signal: AbortSignal.timeout(2000) } as any);
      if (r.ok) return true;
    } catch { /* down */ }
    try {
      const r2 = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(2000) } as any);
      if (r2.status === 400 || r2.status === 401) return true; // responde = de pé
    } catch { /* down */ }
    await sleep(1000);
  }
  return false;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const results: Record<string, boolean> = {};
  const T = randomUUID();
  const uid = randomUUID();
  const email = `g4http-${T.slice(0, 8)}@x.test`;

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [T, 'G4HTTP', `g4h-${T.slice(0, 8)}`, email]);
    const wid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, T, T]);
    await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
      VALUES ($1,$2,$3,'COMISSAO',7777.77,7777.77,'CONCLUIDO',$4,'base',$5)`, [randomUUID(), wid, T, randomUUID(), `${ANO}-0${MES}-10 12:00:00`]);
    const hash = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(
      `INSERT INTO users (id, tenant_id, name, email, password_hash, role, status, mfa_enabled, created_at, updated_at)
       VALUES ($1,$2,'G4 HTTP','${email}',$3,'TENANT_ADMIN','ATIVO',false, now(), now())`, [uid, T, hash]);

    // ── login real ──
    const lr = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PW }),
    });
    const lj: any = await lr.json();
    const token = lj?.data?.access_token ?? lj?.data?.accessToken ?? lj?.accessToken;
    results['Login HTTP do TENANT_ADMIN sem MFA emite accessToken'] = !!token;
    if (!token) { console.log('  login falhou:', JSON.stringify(lj).slice(0, 300)); throw new Error('sem token'); }
    const H = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    const fechar = () => fetch(`${API}/controladoria/periodos/fechar`, {
      method: 'POST', headers: H, body: JSON.stringify({ ano: ANO, mes: MES }),
    }).then(async (r) => ({ status: r.status, body: await r.text() })).catch((e) => ({ status: 0, body: String(e) }));

    // ── dispara 40 fechamentos concorrentes e reinicia o backend no meio ──
    console.log('\n── 40 POST /periodos/fechar concorrentes + docker restart techdriver_backend ──');
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1`, [T]);
    const inflight = Array.from({ length: 40 }, () => fechar());
    await sleep(250);
    let restartMs = 0;
    try { const t0 = Date.now(); execSync('docker restart techdriver_backend', { stdio: 'ignore' }); restartMs = Date.now() - t0; } catch (e) { console.log('  restart err', e); }
    const first = await Promise.all(inflight);
    const ok200 = first.filter((r) => (r.status === 200 || r.status === 201)).length;
    const derrubados = first.filter((r) => r.status === 0 || r.status >= 502).length;
    console.log(`  restart em ${restartMs}ms · 1ª leva: ${ok200} × 200 · ${derrubados} derrubados/502 · outros ${40 - ok200 - derrubados}`);

    // ── espera o backend voltar ──
    const backUp = await waitHealthy();
    results['Backend volta a responder após docker restart'] = backUp;
    console.log(`  backend healthy de novo: ${backUp}`);

    // ── re-login (o processo novo) + retry até convergir ──
    await sleep(1500);
    const lr2 = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const _lj2:any = await lr2.json(); const token2 = _lj2?.data?.access_token ?? _lj2?.data?.accessToken;
    const H2 = { authorization: `Bearer ${token2}`, 'content-type': 'application/json' };
    let retryOk = false;
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`${API}/controladoria/periodos/fechar`, { method: 'POST', headers: H2, body: JSON.stringify({ ano: ANO, mes: MES }) });
      if ((r.status === 200 || r.status === 201)) { retryOk = true; break; }
      await sleep(500);
    }
    results['Retry do fechamento após o restart converge (200)'] = retryOk;

    // ── estado no Postgres ──
    const [{ linhas }] = await db.query(`SELECT count(*)::int linhas FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    const [{ fechados }] = await db.query(`SELECT count(*)::int fechados FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3 AND status='FECHADO' AND snapshot_dre IS NOT NULL`, [T, ANO, MES]);
    const [{ orfaos }] = await db.query(`SELECT count(*)::int orfaos FROM controladoria_periodos WHERE tenant_id=$1 AND status='FECHADO' AND snapshot_dre IS NULL`, [T]);
    const [{ presos }] = await db.query(`SELECT count(*)::int presos FROM controladoria_periodos WHERE tenant_id=$1 AND status='EM_FECHAMENTO'`, [T]);
    results['Pós-restart: exatamente 1 período'] = Number(linhas) === 1;
    results['Pós-restart: exatamente 1 FECHADO com snapshot'] = Number(fechados) === 1;
    results['Pós-restart: 0 snapshot órfão / 0 EM_FECHAMENTO preso'] = Number(orfaos) === 0 && Number(presos) === 0;
    console.log(`  linhas=${linhas} fechados=${fechados} órfãos=${orfaos} presos=${presos}`);

    // ── DRE via HTTP == snapshot ──
    const [{ snap }] = await db.query(`SELECT snapshot_dre snap FROM controladoria_periodos WHERE tenant_id=$1 AND ano=$2 AND mes=$3`, [T, ANO, MES]);
    const dreResp = await fetch(`${API}/controladoria/dre?ano=${ANO}&mes=${MES}&regime=competencia`, { headers: H2 });
    const dre: any = (await dreResp.json() as any)?.data;
    const bate = snap && dre && near(dre.resultadoOperacional, snap.resultadoOperacional) && near(dre.receitaBruta, snap.receitaBruta);
    results['Pós-restart: DRE recomputada via HTTP == snapshot congelado'] = !!bate;
    console.log(`  DRE HTTP resultado=${dre?.resultadoOperacional} vs snapshot=${snap?.resultadoOperacional} → ${!!bate}`);

    console.log(`\n${'═'.repeat(74)}\n  VERIFICAÇÕES GATE 4 — CHAOS BACKEND REAL (HTTP + docker restart)\n${'═'.repeat(74)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(74));
    console.log(`  ${all ? '🟢 GATE 4 — RESTART REAL DO BACKEND NÃO CORROMPE, RETRY CONVERGE' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await db.query(`DELETE FROM controladoria_periodos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM audit_logs WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM users WHERE id=$1`, [uid]).catch(() => {});
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM settings WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    console.log('[cleanup] cenário Gate 4 HTTP removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
