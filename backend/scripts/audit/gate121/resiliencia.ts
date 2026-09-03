/* eslint-disable no-console */
/**
 * GATE 12.1 — FASE 12 · resiliência: queda de Redis, da réplica, do backend e
 * do Postgres — isolada e simultânea. Analytics degrada, NUNCA corrompe nem
 * fica fora do ar por dependência não-crítica.
 */
import {
  API, get, login, seedTenant, seedUser, seedHistorico, backfillEsperar,
  refreshSnapshots, preLimparGate, limpar, AppDataSource, randomUUID,
  DOCKER, sh, sleep,
} from './_lib121';

async function hit(path: string, tk: string, timeoutMs = 20000) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${tk}` }, signal: ctl.signal });
    return { status: r.status, ms: Date.now() - t0, reqId: r.headers.get('x-request-id'), body: await r.json().catch(() => ({})) };
  } catch (e) { return { status: 0, ms: Date.now() - t0, reqId: null, body: {}, aborted: (e as Error).name === 'AbortError' }; }
  finally { clearTimeout(to); }
}
async function backendUp(ms = 120000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { if ((await fetch(`${API}/health`)).status === 200) return true; } catch { /* */ } await sleep(2000); }
  return false;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; if (!v) console.log(`   ✗ ${k}`); };

  const T = randomUUID();
  const eT = `g121r-t-${T.slice(0, 8)}@x.test`, eM = `g121r-m-${randomUUID().slice(0, 8)}@x.test`;
  let redisPaused = false, replicaPaused = false, pgPaused = false;

  try {
    await seedTenant(db, T, 'Resil'); await seedUser(db, randomUUID(), eT, 'TENANT_ADMIN', T);
    await seedUser(db, randomUUID(), eM, 'MASTER_ADMIN', null);
    await seedHistorico(db, T, 15000, 90); await db.query('ANALYZE corridas');
    const tkM = await login(eM), tkT = await login(eT);
    if (!tkM || !tkT) throw new Error('login');
    await backfillEsperar(tkM); await refreshSnapshots(tkM);
    const base = await hit('/analytics/executivo', tkT);
    ok('§12 baseline: /analytics/executivo → 200', base.status === 200);
    const baseRb = base.body?.data?.receitaBruta;

    // ── 1. REDIS DOWN ─────────────────────────────────────────────────
    console.log('  docker pause techdriver_redis');
    sh(`${DOCKER} pause techdriver_redis`); redisPaused = true; await sleep(1500);
    const r1 = await hit('/analytics/executivo', tkT, 10000);
    ok('§12 Redis down: /analytics/executivo continua 200 (cache degrada p/ local/direto)', r1.status === 200);
    ok('§12 Redis down: número igual ao baseline (sem corrupção)', r1.body?.data?.receitaBruta === baseRb);
    ok('§12 Redis down: resposta < 3s (não pendura no cache)', r1.ms < 3000 && !(r1 as any).aborted);
    sh(`${DOCKER} unpause techdriver_redis`); redisPaused = false; await sleep(2000);
    ok('§12 Redis volta: /analytics/executivo → 200', (await hit('/analytics/executivo', tkT)).status === 200);

    // ── 2. RÉPLICA DOWN ──────────────────────────────────────────────
    console.log('  docker pause techdriver_postgres_replica');
    sh(`${DOCKER} pause techdriver_postgres_replica`); replicaPaused = true; await sleep(1500);
    const r2 = await hit('/analytics/executivo', tkT, 15000);
    ok('§12 réplica down: /analytics/executivo continua 200 (fallback p/ primary)', r2.status === 200);
    ok('§12 réplica down: número igual ao baseline', r2.body?.data?.receitaBruta === baseRb);
    ok('§12 réplica down: resposta < 8s', r2.ms < 8000 && !(r2 as any).aborted);
    sh(`${DOCKER} unpause techdriver_postgres_replica`); replicaPaused = false; await sleep(2000);
    ok('§12 réplica volta: /analytics/executivo → 200', (await hit('/analytics/executivo', tkT)).status === 200);

    // ── 3. POSTGRES (primary) DOWN ──────────────────────────────────
    console.log('  docker pause techdriver_postgres');
    sh(`${DOCKER} pause techdriver_postgres`); pgPaused = true; await sleep(1500);
    const r3 = await hit('/analytics/executivo', tkT, 45000);
    console.log(`    PG down: status=${r3.status} em ${r3.ms}ms`);
    ok('§12 PG down: erro 5xx limpo (não 200 falso, não crash), request-id presente', r3.status >= 500 && r3.status < 600 && !!r3.reqId);
    ok('§12 PG down: /health/live segue 200 (não toca DB)', (await hit('/health/live', tkT, 8000)).status === 200);
    sh(`${DOCKER} unpause techdriver_postgres`); pgPaused = false; await sleep(3000);
    let recuperou = false;
    for (let i = 0; i < 15 && !recuperou; i++) { await sleep(2000); recuperou = (await hit('/analytics/executivo', tkT, 12000)).status === 200; }
    ok('§12 PG volta: /analytics/executivo recupera sozinho', recuperou);

    // ── 4. TUDO junto: redis + replica pausados durante a carga ──────
    console.log('  docker pause redis + replica simultâneos');
    sh(`${DOCKER} pause techdriver_redis`); redisPaused = true;
    sh(`${DOCKER} pause techdriver_postgres_replica`); replicaPaused = true;
    await sleep(1500);
    const r4 = await hit('/analytics/executivo', tkT, 20000);
    ok('§12 redis+réplica down juntos: /analytics/executivo → 200 (primary + sem cache)', r4.status === 200 && r4.body?.data?.receitaBruta === baseRb);
    sh(`${DOCKER} unpause techdriver_redis`); redisPaused = false;
    sh(`${DOCKER} unpause techdriver_postgres_replica`); replicaPaused = false;
    await sleep(3000);

    // ── 5. BACKEND kill durante refresh de snapshot ─────────────────
    console.log('  docker restart techdriver_backend');
    sh(`${DOCKER} restart techdriver_backend`);
    ok('§12 backend restart: sobe saudável', await backendUp());
    await sleep(35000); // deixa o job de snapshot rodar 1×
    const tkM2 = await login(`g121r-m2-${randomUUID().slice(0, 8)}@x.test`).catch(() => undefined);
    void tkM2;
    const st = await hit('/analytics/executivo', tkT, 15000);
    ok('§12 pós-restart: Analytics volta a 200 com número consistente', st.status === 200 && st.body?.data?.receitaBruta === baseRb);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    for (const [p, c] of [[redisPaused, 'techdriver_redis'], [replicaPaused, 'techdriver_postgres_replica'], [pgPaused, 'techdriver_postgres']] as const) {
      if (p) { try { sh(`${DOCKER} unpause ${c}`); } catch { /* */ } }
    }
    await sleep(3000);
    await limpar(db, [T]).catch(() => {});
  }

  const total = Object.keys(R).length; const pass = Object.values(R).filter(Boolean).length;
  console.log(`\n${'═'.repeat(96)}\n  GATE 12.1 · FASE 12 — RESILIÊNCIA (${pass}/${total})\n${'═'.repeat(96)}`);
  if (pass < total) for (const [k, v] of Object.entries(R)) if (!v) console.log(`  ❌  ${k}`);
  console.log(pass === total ? '  🟢 REDIS/RÉPLICA/BACKEND CAEM SEM DERRUBAR ANALYTICS · PG DOWN = 503 LIMPO · RECUPERAÇÃO AUTOMÁTICA' : '  ❌ FALHA');
  await AppDataSource.destroy().catch(() => {});
  process.exit(pass === total ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
