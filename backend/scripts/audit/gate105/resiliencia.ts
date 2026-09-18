/* eslint-disable no-console */
/**
 * GATE 10.5 — FASE 6 · resiliência.
 * Pausa o container do Postgres e prova que /analytics/executivo:
 *  - falha com erro HTTP tratado (5xx + requestId), não pendura o cliente
 *  - responde dentro de um teto (não espera para sempre por conexão/resposta)
 *  - se recupera sozinho quando o banco volta
 * SEMPRE despausa no finally.
 */
import { execSync } from 'child_process';
import { API, get, login, seedTenant, seedUser, cleanupTenant, AppDataSource, randomUUID } from './_lib';

const PG = 'techdriver_postgres';
const docker = (cmd: string) => execSync(`docker ${cmd}`, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const T = randomUUID(), e = `g105res-${T.slice(0, 8)}@x.test`;
  let pausado = false;

  try {
    await seedTenant(db, T, 'Resil');
    await seedUser(db, randomUUID(), e, 'TENANT_ADMIN', T);
    const tk = await login(e);
    if (!tk) throw new Error('sem token');
    await AppDataSource.destroy(); // libera nossa conexão antes de pausar o PG

    // baseline: funciona
    const base = await get('/analytics/executivo', tk);
    ok('baseline: /analytics/executivo → 200 com o banco no ar', base.status === 200);

    // ── pausa o Postgres ──
    docker(`pause ${PG}`); pausado = true;
    console.log('  Postgres PAUSADO — chamando /analytics/executivo (timeout do cliente: 15s)...');

    const t0 = Date.now();
    let status = 0; let body: any = {}; let timedOut = false;
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 15000);
      const r = await fetch(`${API}/analytics/executivo`, { headers: { authorization: `Bearer ${tk}` }, signal: ctrl.signal });
      clearTimeout(to);
      status = r.status; body = await r.json().catch(() => ({}));
    } catch {
      timedOut = true;
    }
    const dur = Date.now() - t0;
    console.log(`  → resposta em ${dur}ms · status ${status} · timedOut(cliente)=${timedOut}`);

    ok('§6 resiliência: banco fora → responde em < 15s (não pendura o cliente para sempre)', dur < 15000 && !timedOut);
    ok('§6 resiliência: banco fora → status 5xx tratado (500/503), corpo JSON com success:false', status >= 500 && status < 600 && body?.success === false);
    ok('§6 resiliência: erro de indisponibilidade traz requestId (rastreável)', typeof body?.requestId === 'string' && body.requestId.length > 8);

    // segunda chamada durante o outage não deve piorar (sem loop/acúmulo)
    const t1 = Date.now();
    const r2 = await fetch(`${API}/analytics/executivo`, { headers: { authorization: `Bearer ${tk}` } }).then((r) => r.status).catch(() => 0);
    ok('§6 resiliência: 2ª chamada durante o outage também falha rápido (< 15s), sem travar', Date.now() - t1 < 15000 && r2 >= 500);

    // ── despausa e valida recuperação ──
    docker(`unpause ${PG}`); pausado = false;
    console.log('  Postgres DESPAUSADO — aguardando recuperação...');
    let recuperou = false;
    for (let i = 0; i < 20; i++) {
      const r = await get('/analytics/executivo', tk).catch(() => ({ status: 0 } as any));
      if (r.status === 200) { recuperou = true; console.log(`  recuperado após ~${(i + 1) * 2}s`); break; }
      await new Promise((res) => setTimeout(res, 2000));
    }
    ok('§6 resiliência: backend se recupera sozinho quando o banco volta (sem restart)', recuperou);
  } catch (err) {
    console.error(err); ok('execução sem exceção', false);
  } finally {
    if (pausado) { try { docker(`unpause ${PG}`); } catch { /* noop */ } }
    try {
      if (!AppDataSource.isInitialized) await AppDataSource.initialize();
      await cleanupTenant(AppDataSource.manager, T);
      await AppDataSource.manager.query(`DELETE FROM users WHERE email=$1`, [e]).catch(() => {});
      await AppDataSource.manager.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
      await AppDataSource.destroy();
    } catch { /* noop */ }
  }

  console.log(`\n${'═'.repeat(90)}\n  GATE 10.5 · ANALYTICS — RESILIÊNCIA (FASE 6)\n${'═'.repeat(90)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(90));
  console.log(`  ${all ? '🟢 BANCO FORA → ERRO TRATADO E RÁPIDO · SEM TRAVAMENTO · RECUPERAÇÃO AUTOMÁTICA' : '❌ FALHA DE RESILIÊNCIA'}`);
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
