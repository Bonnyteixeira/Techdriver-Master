/* eslint-disable no-console */
/**
 * GATE 11.5 — FASE 5 · performance nacional (medição isolada).
 * Assume que a carga (corridas + rollup materializado) JÁ existe no banco —
 * roda contra `BIG_TENANT` e a rede. Loga FRESH imediatamente antes de medir
 * (o backfill de escala leva ~40min e estoura o TTL de 15min do access-token,
 * que era o bug que zerava os 200 na bateria do escala.ts).
 *
 * SLA: executivo/financeiro/operacional/corridas p95 < 500ms ; rede p95 < 1s.
 */
import { API, login, seedUser, AppDataSource, randomUUID } from '../gate11/_lib';

const BIG = process.env.BIG_TENANT || '';
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };

async function medir(url: string, tkFn: () => Promise<string>, conc: number, total: number) {
  let tk = await tkFn();
  await fetch(`${API}${url}`, { headers: { authorization: `Bearer ${tk}` } }); // warm
  const lat: number[] = []; let ok200 = 0; let feitos = 0;
  while (feitos < total) {
    const lote = Math.min(conc, total - feitos);
    const res = await Promise.all(Array.from({ length: lote }, async () => {
      const s = Date.now();
      const r = await fetch(`${API}${url}`, { headers: { authorization: `Bearer ${tk}` } });
      await r.text();
      return { ms: Date.now() - s, status: r.status };
    }));
    for (const x of res) { lat.push(x.ms); if (x.status === 200) ok200++; }
    feitos += lote;
    if (feitos % 400 === 0) tk = await tkFn(); // renova o token bem antes dos 15min
  }
  return { p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: Math.max(...lat), ok200, n: lat.length };
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  if (!BIG) throw new Error('defina BIG_TENANT=<uuid>');
  const eBig = `g11perf-t-${randomUUID().slice(0, 8)}@x.test`;
  const eMaster = `g11perf-m-${randomUUID().slice(0, 8)}@x.test`;

  try {
    await db.query(`DELETE FROM users WHERE email LIKE 'g11perf%'`).catch(() => {});
    await seedUser(db, randomUUID(), eBig, 'TENANT_ADMIN', BIG);
    await seedUser(db, randomUUID(), eMaster, 'MASTER_ADMIN', null);

    const [{ c }] = await db.query('SELECT COUNT(*)::bigint c FROM corridas WHERE tenant_id=$1', [BIG]);
    const [{ rn, rt }] = await db.query('SELECT COUNT(*)::int rn, COUNT(DISTINCT tenant_id)::int rt FROM analytics_rollup_diario');
    console.log(`  carga: franquia BIG = ${Number(c).toLocaleString()} corridas · rollup = ${rn} linhas / ${rt} tenants\n`);

    // caches de token (renovados dentro do medir)
    let tkBigCache = ''; let tkMCache = '';
    const tkBig = async () => (tkBigCache = (await login(eBig)) || tkBigCache);
    const tkM = async () => (tkMCache = (await login(eMaster)) || tkMCache);

    const alvos = [
      { nome: 'executivo · BIG', url: '/analytics/executivo', tk: tkBig, sla: 500 },
      { nome: 'financeiro · BIG', url: '/analytics/financeiro', tk: tkBig, sla: 500 },
      { nome: 'operacional · BIG', url: '/analytics/operacional', tk: tkBig, sla: 500 },
      { nome: 'corridas · BIG', url: '/analytics/corridas', tk: tkBig, sla: 500 },
      { nome: 'executivo · REDE', url: '/analytics/executivo', tk: tkM, sla: 1000 },
      { nome: 'financeiro · REDE', url: '/analytics/financeiro', tk: tkM, sla: 1000 },
      { nome: 'comparativos · REDE', url: '/analytics/comparativos', tk: tkM, sla: 1000 },
    ];

    for (const conc of (process.env.CONC ? process.env.CONC.split(',').map(Number) : [1, 10, 60, 120, 500])) {
      console.log(`  ── ${conc} simultânea(s) ──`);
      for (const a of alvos) {
        const total = Math.max(conc, 40);
        const m = await medir(a.url, a.tk, conc, total);
        const v = m.ok200 === m.n && m.p95 < a.sla;
        console.log(`  ${a.nome.padEnd(22)} p50=${String(m.p50).padStart(5)} p95=${String(m.p95).padStart(5)} p99=${String(m.p99).padStart(5)} max=${String(m.max).padStart(6)}ms  200:${m.ok200}/${m.n}  ${v ? '✓' : '❌'}`);
        ok(`§5 [c=${conc}] ${a.nome}: 200 em todas`, m.ok200 === m.n);
        ok(`§5 [c=${conc}] ${a.nome}: P95 ${m.p95}ms < SLA ${a.sla}ms`, m.p95 < a.sla);
      }
    }
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await db.query(`DELETE FROM users WHERE email LIKE 'g11perf%'`).catch(() => {});
  }

  const total = Object.keys(R).length;
  const pass = Object.values(R).filter(Boolean).length;
  console.log(`\n${'═'.repeat(90)}\n  GATE 11.5 · FASE 5 — PERFORMANCE (${pass}/${total})\n${'═'.repeat(90)}`);
  for (const [k, v] of Object.entries(R)) if (!v) console.log(`  ❌  ${k}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(pass === total ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
