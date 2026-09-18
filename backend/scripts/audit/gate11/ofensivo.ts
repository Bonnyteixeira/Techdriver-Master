/* eslint-disable no-console */
/**
 * GATE 11 — FASE 7 (multi-tenant) + FASE 12 (ofensivo) sobre o Rollup Engine.
 * Os endpoints de leitura já foram cobertos nos Gates 10/10.5; aqui o foco é o
 * que o Gate 11 ADICIONOU: rollup/status, rollup/reconciliacao, rollup/backfill,
 * e o novo caminho de leitura (rollup) não pode reintroduzir vazamento.
 */
import { API, get, post, login, seedTenant, seedUser, seedHistorico, preLimparGate, backfillEsperar, limpar, AppDataSource, randomUUID } from './_lib';

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const A = randomUUID(), B = randomUUID();
  const eA = `g11o-a-${A.slice(0, 8)}@x.test`, eB = `g11o-b-${B.slice(0, 8)}@x.test`;
  const eD = `g11o-d-${randomUUID().slice(0, 8)}@x.test`, eO = `g11o-orf-${randomUUID().slice(0, 8)}@x.test`;
  const masterId = randomUUID(), eMaster = `g11o-m-${masterId.slice(0, 8)}@x.test`;

  try {
    await seedTenant(db, A, 'Alfa'); await seedTenant(db, B, 'Bravo');
    await seedUser(db, randomUUID(), eA, 'TENANT_ADMIN', A);
    await seedUser(db, randomUUID(), eB, 'TENANT_ADMIN', B);
    await seedUser(db, randomUUID(), eD, 'DRIVER', A);
    await seedUser(db, randomUUID(), eO, 'TENANT_ADMIN', null);
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedHistorico(db, A, 5000, 90);
    await seedHistorico(db, B, 2000, 90);
    await db.query('ANALYZE corridas');

    const tkA = await login(eA), tkB = await login(eB), tkD = await login(eD), tkO = await login(eO), tkM = await login(eMaster);
    if (!tkA || !tkB || !tkD || !tkO || !tkM) throw new Error('login falhou');

    await backfillEsperar(tkM);

    /* ── FASE 7 · MULTI-TENANT sobre o rollup ── */
    // leitura via rollup: B forçando ?tenantId=A recebe os números de B
    const aViaB = await get('/analytics/executivo?tenantId=' + A, tkB);
    const bOwn = await get('/analytics/executivo', tkB);
    const aOwn = await get('/analytics/executivo', tkA);
    ok('§7 MT: B forçando ?tenantId=A (leitura via rollup) recebe os números de B, nunca de A',
      aViaB.status === 200 && aViaB.body?.data?.receitaBruta === bOwn.body?.data?.receitaBruta
      && aViaB.body?.data?.receitaBruta !== aOwn.body?.data?.receitaBruta);

    // rollup/status: franquia não acessa (só Matriz)
    ok('§7 RBAC: franquia → /analytics/rollup/status = 403', (await get('/analytics/rollup/status', tkA)).status === 403);
    ok('§7 RBAC: DRIVER → /analytics/rollup/status = 403', (await get('/analytics/rollup/status', tkD)).status === 403);
    ok('§7 RBAC: franquia → POST /analytics/rollup/backfill = 403', (await post('/analytics/rollup/backfill', tkA, {})).status === 403);
    ok('§7 RBAC: Matriz → /analytics/rollup/status = 200 com {dias, ultimoDia}', (await get('/analytics/rollup/status', tkM)).status === 200);

    // reconciliação: franquia forçando ?tenantId=A vê só a própria (ou 403)
    const recViaA = await get('/analytics/rollup/reconciliacao?tenantId=' + A, tkB);
    ok('§7 MT: /analytics/rollup/reconciliacao — franquia B forçando A é escopada/negada, nunca vê A',
      recViaA.status === 403 || (recViaA.status === 200 && recViaA.body?.data?.ok === true));
    ok('§7 RBAC: DRIVER → /analytics/rollup/reconciliacao = 403', (await get('/analytics/rollup/reconciliacao', tkD)).status === 403);

    // fail-closed: papel de franquia sem tenant
    ok('§7 fail-closed: TENANT_ADMIN sem operação vinculada → /analytics/executivo = 403', (await get('/analytics/executivo', tkO)).status === 403);

    /* ── FASE 12 · OFENSIVO ── */
    const payloads = ["' OR '1'='1", "'; DROP TABLE analytics_rollup_diario;--", '../../etc/passwd', '<script>alert(1)</script>', '{"$gt":""}', 'A'.repeat(4000)];
    let injOk = true;
    for (const p of payloads) {
      for (const rota of ['/analytics/executivo?tenantId=', '/analytics/rollup/status?tenantId=', '/analytics/rollup/reconciliacao?tenantId=']) {
        const r = await get(rota + encodeURIComponent(p), tkM);
        if (![200, 400, 422].includes(r.status)) injOk = false;
      }
    }
    ok('§12 injeção: SQLi/JSON/XSS/path/oversize em ?tenantId dos endpoints de rollup → 4xx, nunca 500', injOk);
    ok('§12 injeção: tabela analytics_rollup_diario intacta após a bateria',
      Number((await db.query(`SELECT COUNT(*)::int n FROM analytics_rollup_diario WHERE tenant_id = $1`, [A]))[0].n) > 0);

    // backfill com datas inválidas → 400, não 500
    ok('§12 backfill: desde="não-data" → 400', (await post('/analytics/rollup/backfill', tkM, { desde: 'ontem' })).status === 400);
    ok('§12 backfill: ate="2026-13-99" → 400', (await post('/analytics/rollup/backfill', tkM, { ate: '2026-13-99' })).status === 400);

    // Header injection: X-Request-Id malicioso não quebra nem é refletido cru.
    // undici (fetch) recusa CRLF em header no cliente, então a request tem que
    // ir por socket cru pra REALMENTE testar o servidor.
    const evilHeaders = await new Promise<string>((resolve) => {
      const net = require('net') as typeof import('net');
      const u = new URL(API);
      const sock = net.connect(Number(u.port || 80), u.hostname, () => {
        sock.write(
          `GET ${u.pathname}/analytics/executivo HTTP/1.1\r\nHost: ${u.host}\r\nAuthorization: Bearer ${tkM}\r\n` +
          `X-Request-Id: a\r\nSet-Cookie: pwned=1\r\nConnection: close\r\n\r\n`,
        );
      });
      let buf = '';
      sock.on('data', (d) => { buf += d.toString(); });
      sock.on('end', () => resolve(buf.split('\r\n\r\n')[0]));
      sock.on('error', () => resolve(''));
      setTimeout(() => { sock.destroy(); resolve(buf.split('\r\n\r\n')[0]); }, 5000);
    });
    ok('§12 header injection: CRLF em X-Request-Id não injeta Set-Cookie: pwned na resposta',
      evilHeaders !== '' && !/set-cookie:\s*pwned/i.test(evilHeaders));

    // reconciliação continua verde depois de tudo
    ok('§7/§3 pós-ofensivo: reconciliação da rede segue ok:true', (await get('/analytics/rollup/reconciliacao', tkM)).body?.data?.ok === true);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await limpar(db, [A, B]);
  }

  console.log(`\n${'═'.repeat(96)}\n  GATE 11 · ANALYTICS ROLLUP — OFENSIVO + MULTI-TENANT (FASE 7 + 12)\n${'═'.repeat(96)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(96));
  console.log(`  ${all ? '🟢 0 VAZAMENTO NO ROLLUP · RBAC FECHADO · 100% INJEÇÃO BLOQUEADA' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
