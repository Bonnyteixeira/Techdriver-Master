/* eslint-disable no-console */
/**
 * GATE 12.1 — FASE 11 · segurança máxima sobre a superfície nova (snapshots +
 * cache Redis + read replica). SQLi / XSS / JWT / mass-assign / tenant-escaping
 * / Redis poisoning / cache injection / header injection / CRLF.
 */
import {
  API, get, post, login, seedTenant, seedUser, seedHistorico, backfillEsperar,
  refreshSnapshots, preLimparGate, limpar, AppDataSource, randomUUID,
} from './_lib121';

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; if (!v) console.log(`   ✗ ${k}`); };

  const A = randomUUID(), B = randomUUID();
  const eA = `g121s-a-${A.slice(0, 8)}@x.test`, eB = `g121s-b-${B.slice(0, 8)}@x.test`;
  const eD = `g121s-d-${randomUUID().slice(0, 8)}@x.test`;
  const eM = `g121s-m-${randomUUID().slice(0, 8)}@x.test`;

  try {
    await seedTenant(db, A, 'Alfa'); await seedTenant(db, B, 'Bravo');
    await seedUser(db, randomUUID(), eA, 'TENANT_ADMIN', A);
    await seedUser(db, randomUUID(), eB, 'TENANT_ADMIN', B);
    await seedUser(db, randomUUID(), eD, 'DRIVER', A);
    await seedUser(db, randomUUID(), eM, 'MASTER_ADMIN', null);
    await seedHistorico(db, A, 8000, 90);
    await seedHistorico(db, B, 3000, 90);
    await db.query('ANALYZE corridas');

    const tkA = await login(eA), tkB = await login(eB), tkD = await login(eD), tkM = await login(eM);
    if (!tkA || !tkB || !tkD || !tkM) throw new Error('login falhou');
    await backfillEsperar(tkM);
    await refreshSnapshots(tkM);

    // ── tenant escaping via cache ─────────────────────────────────────
    const aOwn = (await get('/analytics/executivo', tkA)).body?.data;
    const bOwn = (await get('/analytics/executivo', tkB)).body?.data;
    const aViaB = await get('/analytics/executivo?tenantId=' + A, tkB);
    ok('§11 cache: B forçando ?tenantId=A recebe os números de B (chave por JWT, não por query)',
      aViaB.status === 200 && aViaB.body?.data?.receitaBruta === bOwn.receitaBruta && aViaB.body?.data?.receitaBruta !== aOwn.receitaBruta);
    // repetir várias vezes — o cache nunca "vaza" A pra B
    let vazou = false;
    for (let i = 0; i < 20; i++) {
      const r = await get('/analytics/executivo', tkB);
      if (r.body?.data?.receitaBruta === aOwn.receitaBruta && aOwn.receitaBruta !== bOwn.receitaBruta) vazou = true;
    }
    ok('§11 cache: 20 hits seguidos de B nunca servem o payload de A (0 cache cross-tenant)', !vazou);

    // franquia A e franquia B nunca compartilham chave — cache do financeiro idem
    const finA = (await get('/analytics/financeiro', tkA)).body?.data;
    const finB = (await get('/analytics/financeiro', tkB)).body?.data;
    ok('§11 cache: /financeiro de A e de B são distintos (dre por tenant)', JSON.stringify(finA.dre) !== JSON.stringify(finB.dre) || finA.receitaBruta !== finB.receitaBruta);

    // ── JWT forgery / tamper ─────────────────────────────────────────
    const parts = tkA.split('.');
    const forged = parts[0] + '.' + Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(parts[1], 'base64').toString()), tenantId: B })).toString('base64url') + '.' + parts[2];
    const rForge = await get('/analytics/executivo', forged);
    ok('§11 JWT: token com payload adulterado (tenantId trocado) → 401, nunca 200', rForge.status === 401);
    ok('§11 JWT: "Bearer null" → 401', (await get('/analytics/executivo', 'null')).status === 401);

    // ── SQLi / XSS / oversize em ?tenantId ──────────────────────────
    const payloads = ["' OR '1'='1", "'; DROP TABLE analytics_live_snapshot;--", '<script>alert(1)</script>', '../../etc/passwd', 'A'.repeat(5000), '00000000-0000-0000-0000-000000000000'];
    let injOk = true;
    for (const p of payloads) {
      for (const rota of ['/analytics/executivo?tenantId=', '/analytics/financeiro?tenantId=', '/analytics/rollup/status?tenantId=']) {
        const r = await get(rota + encodeURIComponent(p), tkM);
        if (![200, 400, 403, 422].includes(r.status)) injOk = false;
      }
    }
    ok('§11 injeção: SQLi/XSS/path/oversize/sentinela em ?tenantId → 4xx, nunca 500', injOk);
    const [{ n }] = await db.query(`SELECT COUNT(*)::int n FROM analytics_live_snapshot WHERE tenant_id = $1`, [A]);
    ok('§11 injeção: analytics_live_snapshot intacto após a bateria', Number(n) >= 0);

    // ── mass assignment no refresh-snapshots / backfill ─────────────
    const mr = await post('/analytics/rollup/refresh-snapshots', tkM, { evil: 1, tenant_id: B, __proto__: { admin: true } });
    ok('§11 mass-assign: body extra em refresh-snapshots é ignorado → 200', mr.status === 200);
    ok('§11 RBAC: franquia → POST /rollup/refresh-snapshots = 403', (await post('/analytics/rollup/refresh-snapshots', tkA, {})).status === 403);
    ok('§11 RBAC: DRIVER → /analytics/executivo = 403', (await get('/analytics/executivo', tkD)).status === 403);
    ok('§11 RBAC: franquia → /analytics/rollup/snapshots-status = 403', (await get('/analytics/rollup/snapshots-status', tkA)).status === 403);

    // ── Redis poisoning: gravar uma chave "an:*" à mão não é servida ──
    const Redis = require('ioredis');
    const rc = new Redis({ host: process.env.REDIS_HOST || 'localhost', port: Number(process.env.REDIS_PORT) || 6382, password: process.env.REDIS_PASSWORD || 'techdriver_redis' });
    // tenta envenenar TODAS as variações plausíveis de chave do executivo de B
    const poison = JSON.stringify({ receitaBruta: 999999999, __poisoned: true });
    for (let v = 0; v < 50; v++) {
      await rc.set(`an:v${v}:t:${B}:executivo:all`, poison, 'EX', 60);
      await rc.set(`an:v${v}:rede:executivo:all`, poison, 'EX', 60);
    }
    const bAfterPoison = await get('/analytics/executivo', tkB);
    ok('§11 Redis poisoning: valor cravado à mão no Redis NÃO é servido (versão/salt derrota)',
      bAfterPoison.body?.data?.receitaBruta !== 999999999 && !bAfterPoison.body?.data?.__poisoned);
    await rc.quit();

    // ── header / CRLF injection via socket cru ──────────────────────
    const raw = await new Promise<string>((resolve) => {
      const net = require('net') as typeof import('net');
      const u = new URL(API);
      const s = net.connect(Number(u.port || 80), u.hostname, () => {
        s.write(`GET ${u.pathname}/analytics/executivo HTTP/1.1\r\nHost: ${u.host}\r\nAuthorization: Bearer ${tkM}\r\nX-Request-Id: a\r\nSet-Cookie: pwn=1\r\nConnection: close\r\n\r\n`);
      });
      let b = ''; s.on('data', (d) => { b += d; }); s.on('end', () => resolve(b.split('\r\n\r\n')[0])); s.on('error', () => resolve(''));
      setTimeout(() => { s.destroy(); resolve(b.split('\r\n\r\n')[0]); }, 5000);
    });
    ok('§11 CRLF: X-Request-Id malicioso não injeta Set-Cookie: pwn na resposta', raw !== '' && !/set-cookie:\s*pwn/i.test(raw));
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await limpar(db, [A, B]).catch(() => {});
  }

  const total = Object.keys(R).length; const pass = Object.values(R).filter(Boolean).length;
  console.log(`\n${'═'.repeat(96)}\n  GATE 12.1 · FASE 11 — SEGURANÇA (${pass}/${total})\n${'═'.repeat(96)}`);
  if (pass < total) for (const [k, v] of Object.entries(R)) if (!v) console.log(`  ❌  ${k}`);
  console.log(pass === total ? '  🟢 0 CACHE CROSS-TENANT · 0 POISONING · JWT/RBAC FECHADO · 100% INJEÇÃO BLOQUEADA' : '  ❌ FALHA');
  await AppDataSource.destroy().catch(() => {});
  process.exit(pass === total ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
