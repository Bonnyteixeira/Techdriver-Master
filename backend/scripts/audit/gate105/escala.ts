/* eslint-disable no-console */
/**
 * GATE 10.5 — FASE 3 · performance em escala.
 * Semeia ~1,4M corridas + payments (1 franquia "grande" com 1M + 4 menores),
 * EXPLAIN ANALYZE de todas as consultas dos 4 endpoints, mede P50/P95/P99 e
 * caça Seq Scan em tabela grande / external merge / temp files.
 *
 * 50M em produção depende de infra; aqui o alvo é provar que:
 *  - o caminho DOMINANTE (1 franquia consulta a própria operação) é indexado e sub-2s
 *  - as janelas rolantes do Gate 10.5 evitam varredura da tabela inteira
 *  - o plano é estável (sem external merge, sem temp file)
 *
 *   N_BIG / N_SMALL via env.
 */
import { API, get, login, seedTenant, seedUser, seedOperacao, cleanupTenant, AppDataSource, randomUUID } from './_lib';

const N_BIG = Number(process.env.N_BIG || 1_000_000);
const N_SMALL = Number(process.env.N_SMALL || 100_000);
const ITER = Number(process.env.ITER || 20);
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const big = randomUUID(), eBig = `g105big-${big.slice(0, 8)}@x.test`;
  const masterId = randomUUID(), eMaster = `g105sm-${masterId.slice(0, 8)}@x.test`;
  const smalls = Array.from({ length: 4 }, () => randomUUID());

  try {
    console.log(`  semeando 1 franquia grande (${N_BIG.toLocaleString()} corridas) + 4 menores (${N_SMALL.toLocaleString()} cada)...`);
    const t0 = Date.now();
    await seedTenant(db, big, 'Grande');
    await seedUser(db, randomUUID(), eBig, 'TENANT_ADMIN', big);
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedOperacao(db, big, N_BIG, 365);
    for (let i = 0; i < smalls.length; i++) {
      await seedTenant(db, smalls[i], `Peq${i}`);
      await seedOperacao(db, smalls[i], N_SMALL, 365);
    }
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments'); await db.query('ANALYZE motoristas'); await db.query('ANALYZE passageiros');
    const [{ tot }] = await db.query('SELECT COUNT(*)::bigint tot FROM corridas');
    console.log(`  seed ok em ${((Date.now() - t0) / 1000).toFixed(0)}s — ${Number(tot).toLocaleString()} corridas na tabela\n`);

    const tk = await login(eBig), tkM = await login(eMaster);
    if (!tk || !tkM) throw new Error('sem token');

    const alvos: { nome: string; url: string; tk: string; sla95: number }[] = [
      { nome: 'executivo · franquia 1M', url: '/analytics/executivo', tk, sla95: 2000 },
      { nome: 'financeiro+DRE · franquia 1M', url: '/analytics/financeiro', tk, sla95: 2000 },
      { nome: 'corridas · franquia 1M', url: '/analytics/corridas', tk, sla95: 2000 },
      { nome: 'operacional · franquia 1M', url: '/analytics/operacional', tk, sla95: 2000 },
      { nome: 'geografico · franquia 1M', url: `/corridas/heatmap?tenantId=${big}`, tk, sla95: 2000 },
      { nome: 'executivo · REDE (Matriz)', url: '/analytics/executivo', tk: tkM, sla95: 5000 },
      { nome: 'financeiro · REDE (Matriz)', url: '/analytics/financeiro', tk: tkM, sla95: 5000 },
      { nome: 'comparativos · REDE (Matriz)', url: '/analytics/comparativos', tk: tkM, sla95: 5000 },
    ];

    console.log(`  medindo ${ITER} iterações/endpoint...\n`);
    for (const a of alvos) {
      await fetch(`${API}${a.url}`, { headers: { authorization: `Bearer ${a.tk}` } }); // warm-up
      const lat: number[] = []; let ok200 = 0;
      for (let i = 0; i < ITER; i++) {
        const s = Date.now();
        const r = await fetch(`${API}${a.url}`, { headers: { authorization: `Bearer ${a.tk}` } });
        lat.push(Date.now() - s); if (r.status === 200) ok200++;
      }
      const p50 = pct(lat, 50), p95 = pct(lat, 95), p99 = pct(lat, 99), max = Math.max(...lat);
      console.log(`  ${a.nome.padEnd(32)} p50=${String(p50).padStart(5)}  p95=${String(p95).padStart(5)}  p99=${String(p99).padStart(5)}  max=${String(max).padStart(5)}ms  (SLA p95<${a.sla95})`);
      ok(`${a.nome}: 200 em ${ITER}/${ITER}`, ok200 === ITER);
      ok(`${a.nome}: P95 ${p95}ms < SLA ${a.sla95}ms`, p95 < a.sla95);
      ok(`${a.nome}: P99 ${p99}ms < 2× SLA`, p99 < a.sla95 * 2);
    }

    // ── EXPLAIN ANALYZE das consultas de fundo ──────────────────────────
    console.log('\n  EXPLAIN ANALYZE das consultas dos endpoints:\n');
    const consultas: { nome: string; sql: string; params: any[]; proibirSeq?: boolean }[] = [
      { nome: 'executivo · totais (franquia)', proibirSeq: true, params: [big], sql:
        `SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE created_at::date=CURRENT_DATE)::int hoje,
                COUNT(*) FILTER (WHERE status='CANCELADA')::int can, COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin
         FROM corridas WHERE ($1::uuid IS NULL OR tenant_id=$1)` },
      { nome: 'executivo · corridasPorHora 365d (franquia)', proibirSeq: true, params: [big], sql:
        `SELECT EXTRACT(HOUR FROM created_at), COUNT(*) FROM corridas
         WHERE created_at >= now() - interval '365 days' AND ($1::uuid IS NULL OR tenant_id=$1) GROUP BY 1` },
      { nome: 'financeiro · receita (franquia)', proibirSeq: true, params: [big], sql:
        `SELECT COALESCE(SUM(amount),0), COALESCE(SUM(platform_fee),0) FROM payments
         WHERE status='APROVADO' AND ($1::uuid IS NULL OR tenant_id=$1)` },
      { nome: 'financeiro · receitaPorFranquia 12m (REDE)', params: [], sql:
        `SELECT t.name, COALESCE(SUM(p.amount),0) FROM payments p JOIN tenants t ON t.id=p.tenant_id
         WHERE p.status='APROVADO' AND p.created_at >= now() - interval '12 months' GROUP BY 1` },
      { nome: 'corridas · porDiaSemana (franquia)', proibirSeq: true, params: [big], sql:
        `SELECT EXTRACT(DOW FROM created_at)::int, COUNT(*)::int FROM corridas WHERE ($1::uuid IS NULL OR tenant_id=$1) GROUP BY 1` },
    ];
    let planosOk = true;
    for (const c of consultas) {
      const rows = await db.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${c.sql}`, c.params);
      const plano = JSON.stringify(rows);
      const seqScanGrande = /"Node Type":"Seq Scan","Parallel Aware":[a-z]+,"Async Capable":[a-z]+,"Relation Name":"corridas"/.test(plano)
        && /"Actual Rows":\s*([0-9]{6,})/.test(plano); // seq scan que de fato leu 100k+ linhas
      const externalMerge = /"Sort Method":"external merge"/.test(plano);
      const tempFiles = /"Temp Read Blocks":\s*[1-9]/.test(plano);
      const execTime = Number((/"Execution Time":\s*([0-9.]+)/.exec(plano) ?? [])[1] ?? 0);
      const bad = (c.proibirSeq && seqScanGrande) || externalMerge || tempFiles;
      if (bad) planosOk = false;
      console.log(`  ${c.nome.padEnd(42)} exec=${execTime.toFixed(0).padStart(6)}ms  ${seqScanGrande ? 'SEQSCAN-GRANDE ' : ''}${externalMerge ? 'EXT-MERGE ' : ''}${tempFiles ? 'TEMP-FILE ' : ''}${bad ? '❌' : '✓'}`);
      ok(`EXPLAIN [${c.nome}]: ${c.proibirSeq ? 'sem seq scan grande em corridas · ' : ''}sem external merge · sem temp file`, !bad);
    }
    ok('§3 escala: todos os planos estáveis (sem sort em disco, sem temp file, caminho por-tenant indexado)', planosOk);

    // ── concorrência: 60 leituras simultâneas (proxy de "exportações massivas") ──
    console.log('\n  60 requisições simultâneas (proxy de exportações corporativas em paralelo)...');
    const cs = Date.now();
    const res = await Promise.all(Array.from({ length: 60 }, (_, i) =>
      fetch(`${API}${i % 2 ? '/analytics/executivo' : '/analytics/financeiro'}`, { headers: { authorization: `Bearer ${i % 3 ? tk : tkM}` } }).then((r) => r.status)));
    const conc200 = res.filter((s) => s === 200).length;
    const dur = Date.now() - cs;
    const health = await get('/health', tk);
    console.log(`  60 concorrentes: ${conc200}/60 OK em ${dur}ms · backend saudável: ${health.status === 200}`);
    ok('§4 exportação massiva: 60 leituras concorrentes → 60/60 OK, sem erro/timeout', conc200 === 60);
    ok('§4 exportação massiva: backend continua saudável depois (sem OOM/leak)', health.status === 200);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    console.log('\n  limpando...');
    for (const t of [big, ...smalls]) await cleanupTenant(db, t);
    await db.query(`DELETE FROM users WHERE email LIKE 'g105%'`).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [[big, ...smalls]]).catch(() => {});
    await db.query('ANALYZE corridas').catch(() => {});
  }

  console.log(`\n${'═'.repeat(100)}\n  GATE 10.5 · ANALYTICS — ESCALA (FASE 3 + 4)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 P95 DENTRO DO SLA · PLANOS INDEXADOS · SEM SORT EM DISCO · 60 CONCORRENTES OK' : '❌ META DE ESCALA NÃO ATINGIDA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
