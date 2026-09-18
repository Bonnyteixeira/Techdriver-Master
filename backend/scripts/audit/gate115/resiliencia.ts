/* eslint-disable no-console */
/**
 * GATE 11.5 — FASE 9 · RESILIÊNCIA.
 * Durante consultas de Analytics: pausa o PostgreSQL (docker pause), verifica
 * que as requisições FALHAM DE FORMA LIMPA E LIMITADA (não penduram para
 * sempre — statement_timeout/query_timeout/connectionTimeoutMillis), que o
 * X-Request-Id continua presente na resposta de erro (correlação), e que ao
 * despausar + reiniciar o backend tudo VOLTA sozinho a 200.
 */
import { execSync } from 'child_process';
import { API, get, post, login, seedTenant, seedUser, seedHistorico, preLimparGate, limpar, AppDataSource, randomUUID } from '../gate11/_lib';

const DOCKER = process.env.DOCKER_BIN || 'docker';
const PG = process.env.PG_CTN || 'techdriver_postgres';
const BE = process.env.BACKEND_CTN || 'techdriver_backend';
const sh = (c: string) => execSync(c, { stdio: 'pipe' }).toString().trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function hit(path: string, tk: string, timeoutMs = 45000) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${tk}` }, signal: ctl.signal });
    const body = await r.text();
    return { status: r.status, ms: Date.now() - t0, reqId: r.headers.get('x-request-id'), body };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, reqId: null, body: String(e), aborted: (e as Error).name === 'AbortError' };
  } finally { clearTimeout(to); }
}

async function backendUp(timeoutMs = 120000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { if ((await fetch(`${API}/health`)).status === 200) return true; } catch { /* */ }
    await sleep(2000);
  }
  return false;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const T = randomUUID();
  const masterId = randomUUID(), eMaster = `g115s-m-${masterId.slice(0, 8)}@x.test`;
  let pausado = false;

  try {
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedTenant(db, T, 'Resil');
    await seedUser(db, randomUUID(), `g115s-${T.slice(0, 8)}@x.test`, 'TENANT_ADMIN', T);
    await seedHistorico(db, T, 20_000, 120);
    await db.query('ANALYZE corridas');
    const tkM = await login(eMaster);
    if (!tkM) throw new Error('sem master');
    await post('/analytics/rollup/backfill', tkM, {});

    // baseline
    const b = await hit('/analytics/executivo?tenantId=' + T, tkM);
    ok('§9 baseline: /analytics/executivo → 200', b.status === 200);
    ok('§9 baseline: resposta traz X-Request-Id', !!b.reqId);

    // ── PAUSA O POSTGRES ────────────────────────────────────────────
    console.log('  docker pause ' + PG);
    sh(`${DOCKER} pause ${PG}`); pausado = true;
    await sleep(1000);

    const dur = await hit('/analytics/executivo?tenantId=' + T, tkM, 60000);
    console.log(`    request com PG pausado: status=${dur.status} em ${dur.ms}ms reqId=${dur.reqId}`);
    ok('§9 PG pausado: a request NÃO pendura pra sempre — resolve em < 40s (timeout do pool/statement)',
      dur.ms < 40000 && !dur.aborted);
    ok('§9 PG pausado: responde erro 5xx limpo (não 200 com dado falso, não crash do processo)',
      dur.status >= 500 && dur.status < 600);
    ok('§9 PG pausado: X-Request-Id preservado na resposta de erro (correlação mantida)', !!dur.reqId);

    // processo do backend continua de pé (/health/live NÃO toca no banco)
    const health = await hit('/health/live', tkM, 10000);
    ok('§9 PG pausado: backend continua vivo (/health/live → 200, não toca DB)', health.status === 200);

    // ── DESPAUSA + RECUPERAÇÃO AUTOMÁTICA ───────────────────────────
    console.log('  docker unpause ' + PG);
    sh(`${DOCKER} unpause ${PG}`); pausado = false;
    let recuperou = false, tentativas = 0;
    for (; tentativas < 15 && !recuperou; tentativas++) {
      await sleep(2000);
      const r = await hit('/analytics/executivo?tenantId=' + T, tkM, 15000);
      recuperou = r.status === 200;
    }
    ok(`§9 recuperação AUTOMÁTICA: após unpause, /analytics/executivo volta a 200 sozinho (${tentativas * 2}s, sem restart)`, recuperou);

    // ── RESTART do backend por cima, ainda tem que servir ───────────
    console.log('  docker restart ' + BE);
    sh(`${DOCKER} restart ${BE}`);
    ok('§9 restart do backend após incidente: sobe saudável', await backendUp());
    // tenant-admin do T (nunca logou ainda → 1º login, sem relogin-MFA)
    const tkT = await login(`g115s-${T.slice(0, 8)}@x.test`);
    const fin = await hit('/analytics/executivo', tkT!, 15000);
    ok('§9 pós-restart: Analytics volta a 200 com dado consistente', fin.status === 200);
    ok('§9 pós-restart: X-Request-Id presente de novo', !!fin.reqId);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    if (pausado) { try { sh(`${DOCKER} unpause ${PG}`); } catch { /* */ } }
    await sleep(2000);
    await limpar(db, [T]).catch(() => {});
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE 11.5 · FASE 9 — RESILIÊNCIA (${total} verificações)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 TIMEOUT TRATADO · REQUEST-ID PRESERVADO · RECUPERAÇÃO AUTOMÁTICA · SEM CRASH' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
