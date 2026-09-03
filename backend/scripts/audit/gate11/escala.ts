/* eslint-disable no-console */
/**
 * GATE 11 — FASE 5 · performance nacional com o Rollup Engine.
 * Semeia ~3M corridas (1 franquia de 2M + N menores) em ~500 dias, faz o
 * backfill, e mede P50/P95/P99 dos 4 endpoints + rede, com 1 / 60 / 120
 * requisições simultâneas. EXPLAIN ANALYZE confirma: nenhum full scan de
 * `corridas`/`payments` no caminho de leitura.
 *
 * SLA: executivo/financeiro/operacional/corridas p95 < 500ms ; rede p95 < 1s.
 */
import { API, get, post, login, seedTenant, seedUser, seedHistorico, preLimparGate, backfillEsperar, limpar, AppDataSource, randomUUID } from './_lib';

const N_BIG = Number(process.env.N_BIG || 2_000_000);
const N_SMALL = Number(process.env.N_SMALL || 150_000);
const N_TENANTS = Number(process.env.N_TENANTS || 6);
const DIAS = Number(process.env.DIAS || 520);
const ITER = Number(process.env.ITER || 30);
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };

async function medir(url: string, tk: string, conc: number, iter: number) {
  await fetch(`${API}${url}`, { headers: { authorization: `Bearer ${tk}` } }); // warm
  const lat: number[] = []; let ok200 = 0;
  const rodadas = Math.ceil(iter / conc);
  for (let r = 0; r < rodadas; r++) {
    const res = await Promise.all(Array.from({ length: conc }, async () => {
      const s = Date.now();
      const resp = await fetch(`${API}${url}`, { headers: { authorization: `Bearer ${tk}` } });
      await resp.text();
      return { ms: Date.now() - s, status: resp.status };
    }));
    for (const x of res) { lat.push(x.ms); if (x.status === 200) ok200++; }
  }
  return { p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99), max: Math.max(...lat), ok200, n: lat.length };
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const big = randomUUID(), eBig = `g11e-big-${big.slice(0, 8)}@x.test`;
  const masterId = randomUUID(), eMaster = `g11e-m-${masterId.slice(0, 8)}@x.test`;
  const smalls = Array.from({ length: N_TENANTS - 1 }, () => randomUUID());

  try {
    const t0 = Date.now();
    console.log(`  seed: 1 franquia de ${N_BIG.toLocaleString()} + ${smalls.length} de ${N_SMALL.toLocaleString()} em ${DIAS} dias...`);
    await seedTenant(db, big, 'Grande');
    await seedUser(db, randomUUID(), eBig, 'TENANT_ADMIN', big);
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedHistorico(db, big, N_BIG, DIAS);
    for (let i = 0; i < smalls.length; i++) {
      await seedTenant(db, smalls[i], `Peq${i}`);
      await seedHistorico(db, smalls[i], N_SMALL, DIAS);
    }
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments');
    const [{ tot }] = await db.query('SELECT COUNT(*)::bigint tot FROM corridas');
    console.log(`  seed ok em ${((Date.now() - t0) / 1000).toFixed(0)}s — ${Number(tot).toLocaleString()} corridas na tabela\n`);

    const tkM = await login(eMaster); const tk = await login(eBig);
    if (!tkM || !tk) throw new Error('sem token');

    console.log('  backfill (job assíncrono)...');
    const tbf = Date.now();
    const bf = await backfillEsperar(tkM, { timeoutMs: 1800000 });
    console.log(`    → ultimoDia=${bf.ultimoDia} dias=${bf.dias} em ${((Date.now() - tbf) / 1000).toFixed(0)}s`);
    ok('§5 backfill concluiu (202 + job, sem headers-timeout do cliente)', bf.enfileirado === true && !bf.timeout && Number(bf.dias) > 0);
    const [{ rn }] = await db.query('SELECT COUNT(*)::int rn FROM analytics_rollup_diario');
    console.log(`    rollup: ${rn} linhas materializadas\n`);

    const alvos: { nome: string; url: string; tk: string; sla: number }[] = [
      { nome: 'executivo · franquia 2M', url: '/analytics/executivo', tk, sla: 500 },
      { nome: 'financeiro · franquia 2M', url: '/analytics/financeiro', tk, sla: 500 },
      { nome: 'operacional · franquia 2M', url: '/analytics/operacional', tk, sla: 500 },
      { nome: 'corridas · franquia 2M', url: '/analytics/corridas', tk, sla: 500 },
      { nome: 'executivo · REDE', url: '/analytics/executivo', tk: tkM, sla: 1000 },
      { nome: 'financeiro · REDE', url: '/analytics/financeiro', tk: tkM, sla: 1000 },
      { nome: 'comparativos · REDE', url: '/analytics/comparativos', tk: tkM, sla: 1000 },
    ];

    for (const conc of (process.env.CONC ? process.env.CONC.split(',').map(Number) : [1, 10, 60, 120, 500])) {
      console.log(`  ── ${conc} requisição(ões) simultânea(s) ──`);
      for (const a of alvos) {
        const m = await medir(a.url, a.tk, conc, Math.max(ITER, conc));
        const veredito = m.p95 < a.sla ? '✓' : '❌';
        console.log(`  ${a.nome.padEnd(28)} p50=${String(m.p50).padStart(5)} p95=${String(m.p95).padStart(5)} p99=${String(m.p99).padStart(5)} max=${String(m.max).padStart(6)}ms  (200: ${m.ok200}/${m.n})  ${veredito}`);
        ok(`§5 [c=${conc}] ${a.nome}: 200 em todas`, m.ok200 === m.n);
        ok(`§5 [c=${conc}] ${a.nome}: P95 ${m.p95}ms < SLA ${a.sla}ms`, m.p95 < a.sla);
        ok(`§5 [c=${conc}] ${a.nome}: sem timeout (p99 ${m.p99}ms < ${a.sla * 3})`, m.p99 < a.sla * 3);
      }
    }

    // ── EXPLAIN ANALYZE — nenhum full scan de corridas/payments na leitura ──
    console.log('\n  EXPLAIN ANALYZE (leitura do rollup):');
    const consultas = [
      { nome: 'somaHistorico · escalares (franquia)', sql: `SELECT COALESCE(SUM(corridas_total),0), COALESCE(SUM(receita_bruta),0) FROM analytics_rollup_diario WHERE dia < now()::date AND tenant_id = $1`, params: [big] },
      { nome: 'somaHistorico · por_hora jsonb (REDE)', sql: `SELECT key, SUM((value->>'total')::int) FROM analytics_rollup_diario r, jsonb_each(r.por_hora) WHERE dia < now()::date GROUP BY key`, params: [] },
      { nome: 'hojeAoVivo (franquia — 1 dia)', sql: `SELECT COUNT(*) FROM corridas WHERE created_at >= now()::date AND tenant_id = $1`, params: [big] },
      { nome: 'receitaPorFranquia (REDE, do rollup)', sql: `SELECT r.tenant_id, SUM(r.receita_bruta) FROM analytics_rollup_diario r WHERE r.dia < now()::date GROUP BY 1`, params: [] },
    ];
    let planosOk = true;
    for (const c of consultas) {
      const rows = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${c.sql}`, c.params);
      const plano = JSON.stringify(rows);
      const seqCorridas = /"Node Type":"Seq Scan"[^}]*"Relation Name":"corridas"/.test(plano) && /"Actual Rows":\s*[0-9]{5,}/.test(plano);
      const seqPayments = /"Node Type":"Seq Scan"[^}]*"Relation Name":"payments"/.test(plano) && /"Actual Rows":\s*[0-9]{5,}/.test(plano);
      const extMerge = /"Sort Method":"external merge"/.test(plano);
      const exec = Number((/"Execution Time":\s*([0-9.]+)/.exec(plano) ?? [])[1] ?? 0);
      const bad = seqCorridas || seqPayments || extMerge;
      if (bad) planosOk = false;
      console.log(`  ${c.nome.padEnd(40)} exec=${exec.toFixed(0).padStart(6)}ms  ${bad ? '❌ FULL SCAN' : '✓'}`);
      ok(`§4 EXPLAIN [${c.nome}]: sem full scan de corridas/payments, sem external merge`, !bad);
    }
    ok('§4 leitura do rollup: 0 full scan histórico', planosOk);

    // saúde após a carga
    const health = await get('/health', tk);
    ok('§5 backend saudável após a bateria (sem OOM)', health.status === 200);

    // ── FASE 13 · dimensionamento do rollup ────────────────────────────
    const [dim] = await db.query(`
      SELECT COUNT(*)::int linhas,
             pg_relation_size('analytics_rollup_diario') heap,
             pg_total_relation_size('analytics_rollup_diario') total,
             (pg_total_relation_size('analytics_rollup_diario')::numeric / NULLIF(COUNT(*),0)) bytes_linha
      FROM analytics_rollup_diario`);
    const bl = Number(dim.bytes_linha || 0);
    console.log(`\n  FASE 13 — rollup: ${dim.linhas} linhas, heap ${(Number(dim.heap) / 1048576).toFixed(1)} MB, total ${(Number(dim.total) / 1048576).toFixed(1)} MB, ~${bl.toFixed(0)} B/linha (total, overhead fixo inflado a este volume)`);
    const linhas5a = 500 * 365 * 5; // 912.500
    const projGB = linhas5a * bl / 1073741824;
    console.log(`  FASE 13 — projeção 500 franquias × 5 anos = ${linhas5a.toLocaleString()} linhas ≈ ${projGB.toFixed(2)} GB (heap+índices)`);
    ok('§13 rollup < 4KB por linha (crescimento sustentável — cada linha é ~20 escalares + 5 jsonb pequenos)', bl > 0 && bl < 4096);
    ok('§13 projeção 5 anos < 10 GB (cabe folgado, ~1% de corridas, sem particionamento)', projGB < 10);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    console.log('\n  limpando...');
    await limpar(db, [big, ...smalls]);
    await db.query('ANALYZE corridas').catch(() => {});
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE 11 · ANALYTICS ROLLUP — ESCALA NACIONAL (${total} verificações)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { if (!v) { console.log(`  ❌  ${k}`); all = false; } }
  console.log(`  ${all ? `✅ ${total}/${total}` : ''}`);
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 P95 < 500ms (endpoint) · < 1s (rede) · 0 FULL SCAN · 120 CONCORRENTES OK' : '❌ SLA NACIONAL NÃO ATINGIDO'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
