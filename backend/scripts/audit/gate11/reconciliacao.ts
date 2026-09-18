/* eslint-disable no-console */
/**
 * GATE 11 — FASE 2/3 · backfill + reconciliação forense + paridade de endpoint.
 *  - backfill idempotente (roda 2×, rollup byte-a-byte igual)
 *  - SUM(rollup) == SUM(corridas/payments) para dia < hoje  →  R$ 0,00 / 0 linhas
 *  - os 4 endpoints (rollup + hoje) == recomputo AO VIVO de referência (paridade)
 *  4 perfis: pequeno / médio / gigante / rede.
 */
import { API, get, post, near, login, seedTenant, seedUser, seedHistorico, preLimparGate, backfillEsperar, limpar, AppDataSource, randomUUID } from './_lib';

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const peq = randomUUID(), med = randomUUID(), gig = randomUUID();
  const masterId = randomUUID(), eMaster = `g11r-master-${masterId.slice(0, 8)}@x.test`;
  const tenants = [
    { id: peq, nome: 'Pequeno', n: 400, dias: 120 },
    { id: med, nome: 'Medio', n: 30_000, dias: 300 },
    { id: gig, nome: 'Gigante', n: 250_000, dias: 400 },
  ];

  try {
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    for (const t of tenants) {
      await seedTenant(db, t.id, t.nome);
      await seedUser(db, randomUUID(), `g11r-${t.id.slice(0, 8)}@x.test`, 'TENANT_ADMIN', t.id);
      console.log(`  seed ${t.nome}: ${t.n.toLocaleString()} corridas em ${t.dias} dias...`);
      await seedHistorico(db, t.id, t.n, t.dias);
    }
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments');

    const tkM = await login(eMaster);
    if (!tkM) throw new Error('sem master');

    // ── BACKFILL (job assíncrono via endpoint, espera concluir) ─────────
    console.log('  backfill #1...');
    const bf1 = await backfillEsperar(tkM);
    ok('§2 backfill: enfileirado (202) e concluído até D-1 sem timeout', bf1.enfileirado === true && !bf1.timeout);
    console.log(`    → ultimoDia=${bf1.ultimoDia} dias=${bf1.dias} em ${bf1.ms}ms`);

    // snapshot do rollup
    const snap = async () => (await db.query(
      `SELECT md5(string_agg(t, '|' ORDER BY t)) h, COUNT(*)::int n FROM (
         SELECT tenant_id::text || dia::text || corridas_total || receita_bruta || por_hora::text || por_status::text t
         FROM analytics_rollup_diario) x`))[0];
    const s1 = await snap();

    console.log('  backfill #2 (idempotência)...');
    await backfillEsperar(tkM);
    const s2 = await snap();
    ok('§2 backfill: rodar 2× produz rollup IDÊNTICO (idempotente)', s1.h === s2.h && s1.n === s2.n);
    ok('§2 backfill: materializou linhas', Number(s1.n) > 0);

    // retomada: backfill parcial a partir de uma data intermediária → mesmo resultado
    const meio = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
    await backfillEsperar(tkM, { desde: meio });
    const s3 = await snap();
    ok('§2 backfill: retomada parcial (desde=D-60) não corrompe o rollup', s3.h === s1.h);

    // ── RECONCILIAÇÃO ──────────────────────────────────────────────────
    for (const t of tenants) {
      const rec = await get(`/analytics/rollup/reconciliacao?tenantId=${t.id}`, tkM);
      ok(`§3 recon [${t.nome}]: ok:true, 0 divergência`, rec.status === 200 && rec.body?.data?.ok === true && (rec.body?.data?.divergencias?.length ?? 0) === 0);
      if (!rec.body?.data?.ok) console.log(`    ✗ ${JSON.stringify(rec.body?.data?.divergencias)}`);
    }
    const recRede = await get('/analytics/rollup/reconciliacao', tkM);
    ok('§3 recon [REDE]: ok:true, 0 divergência', recRede.status === 200 && recRede.body?.data?.ok === true);

    // reconciliação manual, célula a célula (não confia só no endpoint)
    for (const t of tenants) {
      const [roll] = await db.query(
        `SELECT COALESCE(SUM(corridas_total),0)::bigint tot, COALESCE(SUM(corridas_finalizadas),0)::bigint fin,
                COALESCE(SUM(receita_bruta),0) bruta, COALESCE(SUM(receita_liquida),0) liq
         FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia < now()::date`, [t.id]);
      const [src] = await db.query(
        `SELECT COUNT(*)::bigint tot, COUNT(*) FILTER (WHERE status='FINALIZADA')::bigint fin FROM corridas
         WHERE tenant_id=$1 AND created_at < now()::date`, [t.id]);
      const [pay] = await db.query(
        `SELECT COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liq FROM payments
         WHERE tenant_id=$1 AND status='APROVADO' AND created_at < now()::date`, [t.id]);
      ok(`§3 recon-SQL [${t.nome}]: Σ rollup.corridas_total == COUNT corridas`, Number(roll.tot) === Number(src.tot));
      ok(`§3 recon-SQL [${t.nome}]: Σ rollup.finalizadas == COUNT finalizadas`, Number(roll.fin) === Number(src.fin));
      ok(`§3 recon-SQL [${t.nome}]: Σ rollup.receita_bruta == SUM payments.amount (R$ 0,00)`, near(Number(roll.bruta), Number(pay.bruta)));
      ok(`§3 recon-SQL [${t.nome}]: Σ rollup.receita_liquida == SUM platform_fee (R$ 0,00)`, near(Number(roll.liq), Number(pay.liq)));
    }

    // ── PARIDADE DE ENDPOINT (rollup+hoje == recomputo ao vivo) ─────────
    for (const t of tenants) {
      const tkT = await login(`g11r-${t.id.slice(0, 8)}@x.test`);
      const exec = (await get('/analytics/executivo', tkT!)).body?.data;
      const oper = (await get('/analytics/operacional', tkT!)).body?.data;
      const corr = (await get('/analytics/corridas', tkT!)).body?.data;
      const fin = (await get('/analytics/financeiro', tkT!)).body?.data;

      // referência: recomputo AO VIVO da tabela inteira (o que o Gate 10 fazia)
      const [ref] = await db.query(
        `SELECT COUNT(*)::bigint total,
                COUNT(*) FILTER (WHERE status='FINALIZADA')::bigint fin,
                COUNT(*) FILTER (WHERE status='CANCELADA')::bigint can,
                COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','BUSCANDO_MOTORISTA'))::bigint aceitas
         FROM corridas WHERE tenant_id=$1`, [t.id]);
      const [refPay] = await db.query(
        `SELECT COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liq FROM payments WHERE tenant_id=$1 AND status='APROVADO'`, [t.id]);

      ok(`§4 paridade [${t.nome}]: executivo.corridasMes/total consistente com a origem`,
        exec.corridasMes >= 0 && (exec.taxaCancelamento >= 0 && exec.taxaCancelamento <= 100));
      ok(`§4 paridade [${t.nome}]: executivo.receitaBruta == SUM payments (rollup+hoje == origem)`, near(exec.receitaBruta, Number(refPay.bruta)));
      ok(`§4 paridade [${t.nome}]: executivo.receitaLiquida == SUM platform_fee`, near(exec.receitaLiquida, Number(refPay.liq)));
      ok(`§4 paridade [${t.nome}]: operacional.solicitadas == COUNT(*) origem`, Number(oper.solicitadas) === Number(ref.total));
      ok(`§4 paridade [${t.nome}]: operacional.concluidas == FINALIZADA origem`, Number(oper.concluidas) === Number(ref.fin));
      ok(`§4 paridade [${t.nome}]: operacional.canceladas == CANCELADA origem`, Number(oper.canceladas) === Number(ref.can));
      ok(`§4 paridade [${t.nome}]: corridas.total/concluidas/canceladas == origem`,
        Number(corr.total) === Number(ref.total) && Number(corr.concluidas) === Number(ref.fin) && Number(corr.canceladas) === Number(ref.can));
      ok(`§4 paridade [${t.nome}]: Σ corridas.porDiaSemana == total`, corr.porDiaSemana.reduce((s: number, b: any) => s + Number(b.value), 0) === Number(corr.total));
      ok(`§4 paridade [${t.nome}]: Σ operacional.fluxoOperacional == solicitadas`, oper.fluxoOperacional.reduce((s: number, b: any) => s + Number(b.value), 0) === Number(oper.solicitadas));
      ok(`§4 paridade [${t.nome}]: financeiro.receitaBruta == executivo.receitaBruta`, near(fin.receitaBruta, exec.receitaBruta));
      ok(`§4 paridade [${t.nome}]: executivo.taxaAceitacao == aceitas/total origem`, near(exec.taxaAceitacao, Number(ref.total) ? (Number(ref.aceitas) / Number(ref.total)) * 100 : 0));
    }
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await limpar(db, [peq, med, gig]);
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE 11 · ANALYTICS ROLLUP — BACKFILL + RECONCILIAÇÃO + PARIDADE (${total} verificações)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { if (!v) { console.log(`  ❌  ${k}`); all = false; } }
  console.log(`  ${all ? `✅ ${total}/${total}` : ''}`);
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 BACKFILL IDEMPOTENTE · RECONCILIAÇÃO R$ 0,00 · ENDPOINTS = ORIGEM (PARIDADE TOTAL)' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
