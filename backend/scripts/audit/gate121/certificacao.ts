/* eslint-disable no-console */
/**
 * GATE 12.1 — Remediação & Certificação Nacional (bancada 4 vCPU).
 *
 * FASE 1  profile: cada endpoint crítico toca SÓ rollup + snapshots (EXPLAIN).
 * FASE 2  fan-out: 0 chamada a Motoristas/Passageiros/Tracking/DRE no hot path.
 * FASE 3  controladoria_snapshot: DRE materializada, nunca calculada no request.
 * FASE 4  analytics_live_snapshot: dia corrente + contadores, 0 COUNT/GROUP BY.
 * FASE 6  read replica: leitura de dashboard roteada para o standby.
 * FASE 8/9 perf: p95/p99 sob 1/5/20/50/100 concorrentes vs SLA.
 * FASE 10 reconciliação forense: Analytics == rollup+live == origem == DRE. R$ 0,00.
 */
import {
  API, get, post, login, seedTenant, seedUser, seedHistorico, backfillEsperar,
  preLimparGate, limpar, AppDataSource, randomUUID,
  refreshSnapshots, snapshotsStatus, medir, sh, DOCKER, sleep,
} from './_lib121';

const N_BIG = Number(process.env.N_BIG || 1_000_000);
const N_SMALL = Number(process.env.N_SMALL || 100_000);
const N_TEN = Number(process.env.N_TEN || 6);
const DIAS = Number(process.env.DIAS || 400);
const near = (a: number, b: number, tol = 0.02) => Math.abs(Number(a) - Number(b)) <= tol;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; if (!v) console.log(`   ✗ ${k}`); };

  const big = randomUUID();
  const smalls = Array.from({ length: N_TEN - 1 }, () => randomUUID());
  const all = [big, ...smalls];
  const eBig = `g121-big-${big.slice(0, 8)}@x.test`;
  const eMaster = `g121-m-${randomUUID().slice(0, 8)}@x.test`;
  const eMaster2 = `g121-m2-${randomUUID().slice(0, 8)}@x.test`;

  try {
    console.log(`  seed: 1 franquia de ${N_BIG.toLocaleString()} + ${smalls.length}×${N_SMALL.toLocaleString()} em ${DIAS}d...`);
    await seedTenant(db, big, 'Grande'); await seedUser(db, randomUUID(), eBig, 'TENANT_ADMIN', big);
    await seedUser(db, randomUUID(), eMaster, 'MASTER_ADMIN', null);
    await seedUser(db, randomUUID(), eMaster2, 'MASTER_ADMIN', null);
    const t0 = Date.now();
    await seedHistorico(db, big, N_BIG, DIAS);
    for (const s of smalls) { await seedTenant(db, s, `Peq${s.slice(0, 4)}`); await seedHistorico(db, s, N_SMALL, DIAS); }
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments'); await db.query('ANALYZE motoristas'); await db.query('ANALYZE passageiros');
    const [{ tot }] = await db.query('SELECT COUNT(*)::bigint tot FROM corridas');
    console.log(`  seed ok em ${((Date.now() - t0) / 1000).toFixed(0)}s — ${Number(tot).toLocaleString()} corridas\n`);

    const tkM = await login(eMaster); const tk = await login(eBig);
    if (!tkM || !tk) throw new Error('sem token');

    console.log('  backfill do rollup...');
    const bf = await backfillEsperar(tkM, { timeoutMs: 1800000 });
    ok('§ backfill do rollup concluiu', bf.enfileirado && !bf.timeout && Number(bf.dias) > 0);

    console.log('  refresh dos snapshots (live + controladoria)...');
    ok('§4 POST /rollup/refresh-snapshots → 200', (await refreshSnapshots(tkM)) === 200);
    const st = await snapshotsStatus(tkM);
    console.log(`    live: ${st?.live?.tenants} tenants · ctb: ${st?.controladoria?.celulas} células · réplica: ${st?.replica?.enabled ? `lag ${st.replica.lagSeconds}s` : 'off'}`);
    ok('§4 analytics_live_snapshot tem 1 linha por tenant', st?.live?.tenants >= N_TEN);
    ok('§3 controladoria_snapshot materializado (rede + tenants)', st?.controladoria?.celulas >= 1);
    ok('§6 read replica ATIVA', st?.replica?.enabled === true);
    ok('§6 replica lag < 5s', typeof st?.replica?.lagSeconds === 'number' && st.replica.lagSeconds < 5);

    // ── FASE 1/2 — EXPLAIN: hot path toca só rollup + snapshots ──────────
    console.log('\n  FASE 1/2 — EXPLAIN dos caminhos de leitura:');
    const consultas = [
      { n: 'executivo → somaHistorico (rollup)', sql: `SELECT COALESCE(SUM(corridas_total),0),COALESCE(SUM(receita_bruta),0) FROM analytics_rollup_diario WHERE dia < now()::date AND tenant_id = $1`, p: [big] },
      { n: 'executivo → live snapshot (1 linha)', sql: `SELECT * FROM analytics_live_snapshot WHERE tenant_id = $1`, p: [big] },
      { n: 'financeiro → controladoria snapshot', sql: `SELECT dre FROM controladoria_snapshot WHERE escopo='TENANT' AND tenant_id = $1 AND ano=EXTRACT(YEAR FROM now())::int AND mes=EXTRACT(MONTH FROM now())::int`, p: [big] },
      { n: 'REDE → live snapshot (SUM ~500 linhas)', sql: `SELECT COUNT(*), SUM(corridas_total), SUM(motoristas_ativos) FROM analytics_live_snapshot`, p: [] },
    ];
    let planosOk = true;
    for (const c of consultas) {
      const rows = await db.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${c.sql}`, c.p);
      const plano = JSON.stringify(rows);
      const bad = /"Relation Name":"(corridas|payments|motoristas|passageiros|tracking_locations|wallet_transactions)"/.test(plano);
      const exec = Number((/"Execution Time":\s*([0-9.]+)/.exec(plano) ?? [])[1] ?? 0);
      if (bad) planosOk = false;
      console.log(`    ${c.n.padEnd(42)} ${exec.toFixed(1).padStart(7)}ms  ${bad ? '❌ toca tabela transacional' : '✓'}`);
      ok(`§1 [${c.n}] não toca corridas/payments/motoristas/passageiros/tracking/wallet`, !bad);
    }
    ok('§2 hot path 100% em rollup + snapshots (0 fan-out)', planosOk);

    // ── FASE 6 — leitura roteada para a réplica ────────────────────────
    console.log('\n  FASE 6 — roteamento de leitura:');
    // zera o baseline de atividade na réplica, dispara reads, mede atividade
    const scanSql = `SELECT COALESCE(SUM(idx_scan+seq_scan),0) FROM pg_stat_user_tables WHERE relname IN ('analytics_hist_consolidado','analytics_rollup_diario','analytics_live_snapshot')`;
    const antes = Number(sh(`${DOCKER} exec techdriver_postgres_replica psql -U techdriver -d techdriver_db -tAc "${scanSql}"`));
    // burst cache-miss: query variando pra não bater 100% no cache
    for (let i = 0; i < 40; i++) { await get('/analytics/executivo', tk); await get('/analytics/comparativos', tkM); }
    await sleep(1000);
    const depois = Number(sh(`${DOCKER} exec techdriver_postgres_replica psql -U techdriver -d techdriver_db -tAc "${scanSql}"`));
    const primAntes = Number(sh(`${DOCKER} exec techdriver_postgres psql -U techdriver -d techdriver_db -tAc "${scanSql}"`));
    console.log(`    scans em consolidado/rollup/live na RÉPLICA: +${depois - antes}`);
    ok('§6 leituras de Analytics bateram na RÉPLICA (scan count subiu no standby)', depois > antes);
    void primAntes;

    // ── FASE 10 — reconciliação forense ───────────────────────────────
    console.log('\n  FASE 10 — reconciliação forense:');
    await refreshSnapshots(tkM);
    // analytics_hist_consolidado == agregação DIRETA do rollup, por tenant + REDE
    for (const tid of [big, smalls[0], '00000000-0000-0000-0000-000000000000']) {
      const [cons] = await db.query(`SELECT total, finalizadas, receita_bruta, receita_liquida FROM analytics_hist_consolidado WHERE tenant_id=$1`, [tid]);
      const cond = tid === '00000000-0000-0000-0000-000000000000' ? '1=1' : `tenant_id='${tid}'`;
      const [dir] = await db.query(
        `SELECT COALESCE(SUM(corridas_total),0)::bigint total, COALESCE(SUM(corridas_finalizadas),0)::bigint fin,
                COALESCE(SUM(receita_bruta),0) rb, COALESCE(SUM(receita_liquida),0) rl
         FROM analytics_rollup_diario WHERE dia < now()::date AND ${cond}`);
      ok(`§10 [${tid.slice(0, 6)}] hist_consolidado.total == Σrollup (direto)`, Number(cons?.total ?? 0) === Number(dir.total));
      ok(`§10 [${tid.slice(0, 6)}] hist_consolidado.finalizadas == Σrollup`, Number(cons?.finalizadas ?? 0) === Number(dir.fin));
      ok(`§10 [${tid.slice(0, 6)}] hist_consolidado.receita_bruta == Σrollup (R$ 0,00)`, near(Number(cons?.receita_bruta ?? 0), Number(dir.rb), 0.01));
      ok(`§10 [${tid.slice(0, 6)}] hist_consolidado.receita_liquida == Σrollup (R$ 0,00)`, near(Number(cons?.receita_liquida ?? 0), Number(dir.rl), 0.01));
    }
    for (const tid of [big, smalls[0]]) {
      // live snapshot == recompute ao vivo
      const [snap] = await db.query(`SELECT corridas_total, corridas_finalizadas, corridas_canceladas, receita_bruta FROM analytics_live_snapshot WHERE tenant_id=$1`, [tid]);
      const [vivo] = await db.query(
        `SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin,
                COUNT(*) FILTER (WHERE status='CANCELADA')::int can,
                COALESCE((SELECT SUM(amount) FROM payments WHERE tenant_id=$1 AND status='APROVADO' AND created_at>=now()::date),0) bruta
         FROM corridas WHERE tenant_id=$1 AND created_at >= now()::date`, [tid]);
      ok(`§10 [${tid.slice(0, 6)}] live_snapshot.corridas_total == recompute ao vivo`, Number(snap?.corridas_total ?? 0) === Number(vivo.total));
      ok(`§10 [${tid.slice(0, 6)}] live_snapshot.finalizadas == ao vivo`, Number(snap?.corridas_finalizadas ?? 0) === Number(vivo.fin));
      ok(`§10 [${tid.slice(0, 6)}] live_snapshot.receita_bruta == SUM payments hoje (R$ 0,00)`, near(Number(snap?.receita_bruta ?? 0), Number(vivo.bruta)));
    }
    // rollup + live == Analytics endpoint
    const exec = (await get('/analytics/executivo', tk)).body?.data;
    const [rollupBig] = await db.query(`SELECT COALESCE(SUM(receita_bruta),0) b FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia<now()::date`, [big]);
    const [liveBig] = await db.query(`SELECT receita_bruta b, dia FROM analytics_live_snapshot WHERE tenant_id=$1`, [big]);
    const hojeStr = new Date().toISOString().slice(0, 10);
    const espReceita = Number(rollupBig.b) + (String(liveBig.dia).slice(0, 10) === hojeStr ? Number(liveBig.b) : 0);
    ok('§10 /analytics/executivo.receitaBruta == Σrollup + live_snapshot (R$ 0,00)', near(exec.receitaBruta, espReceita));
    // DRE do endpoint == snapshot == recompute ao vivo do motor
    const fin = (await get('/analytics/financeiro', tk)).body?.data;
    const [snapDre] = await db.query(
      `SELECT (dre->>'receitaBruta')::numeric rb, (dre->>'resultadoOperacional')::numeric ro
       FROM controladoria_snapshot WHERE escopo='TENANT' AND tenant_id=$1 AND ano=EXTRACT(YEAR FROM now())::int AND mes=EXTRACT(MONTH FROM now())::int`, [big]);
    ok('§10 /analytics/financeiro.dre.receitaBrutaPlataforma == controladoria_snapshot', near(fin.dre.receitaBrutaPlataforma, Number(snapDre?.rb ?? 0), 0.02));
    ok('§10 /analytics/financeiro.dre.resultadoOperacional == controladoria_snapshot', near(fin.dre.resultadoOperacional, Number(snapDre?.ro ?? 0), 0.02));

    // ── FASE 8/9 — performance ────────────────────────────────────────
    console.log('\n  FASE 8/9 — performance sob concorrência:');
    let tkMc = ''; let tkc = '';
    const fM = async () => (tkMc = (await login(eMaster2)) || tkMc);
    const fT = async () => (tkc = (await login(eBig)) || tkc);
    const alvos = [
      { nome: 'executivo·franquia', url: '/analytics/executivo', tk: fT, sla: 250 },
      { nome: 'financeiro·franquia', url: '/analytics/financeiro', tk: fT, sla: 250 },
      { nome: 'operacional·franquia', url: '/analytics/operacional', tk: fT, sla: 250 },
      { nome: 'corridas·franquia', url: '/analytics/corridas', tk: fT, sla: 250 },
      { nome: 'executivo·REDE', url: '/analytics/executivo', tk: fM, sla: 500 },
      { nome: 'financeiro·REDE', url: '/analytics/financeiro', tk: fM, sla: 500 },
      { nome: 'operacional·REDE', url: '/analytics/operacional', tk: fM, sla: 500 },
      { nome: 'comparativos·REDE', url: '/analytics/comparativos', tk: fM, sla: 500 },
    ];
    for (const conc of (process.env.CONC ? process.env.CONC.split(',').map(Number) : [1, 5, 20, 50, 100])) {
      console.log(`  ── ${conc} simultânea(s) ──`);
      for (const a of alvos) {
        const m = await medir(a.url, a.tk, conc, Math.max(conc, 40));
        const v = m.ok200 === m.n && m.p95 < a.sla && m.p99 < 1000;
        console.log(`  ${a.nome.padEnd(20)} p50=${String(m.p50).padStart(4)} p95=${String(m.p95).padStart(4)} p99=${String(m.p99).padStart(4)} max=${String(m.max).padStart(5)}ms 200:${m.ok200}/${m.n} ${v ? '✓' : '❌'}`);
        ok(`§9 [c=${conc}] ${a.nome}: 200 em todas`, m.ok200 === m.n);
        ok(`§9 [c=${conc}] ${a.nome}: P95 ${m.p95}ms < ${a.sla}ms`, m.p95 < a.sla);
        ok(`§9 [c=${conc}] ${a.nome}: P99 ${m.p99}ms < 1000ms`, m.p99 < 1000);
      }
    }
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    console.log('\n  limpando...');
    await limpar(db, all).catch(() => {});
  }

  const total = Object.keys(R).length;
  const pass = Object.values(R).filter(Boolean).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE 12.1 — CERTIFICAÇÃO NACIONAL (${pass}/${total})\n${'═'.repeat(100)}`);
  if (pass < total) for (const [k, v] of Object.entries(R)) if (!v) console.log(`  ❌  ${k}`);
  console.log(pass === total ? '  🟢 SLA ATINGIDO · 0 FAN-OUT · REPLICA OK · RECONCILIAÇÃO R$ 0,00' : '  ❌ REPROVADO');
  await AppDataSource.destroy().catch(() => {});
  process.exit(pass === total ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
