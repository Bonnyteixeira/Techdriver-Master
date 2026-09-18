/* eslint-disable no-console */
/**
 * GATE 11.5 — FASE 8 · CORRUPÇÃO CONTROLADA.
 * Adultera de propósito `analytics_rollup_diario` (linha alterada, linha
 * apagada, receita torta) e prova que a reconciliação forense DETECTA — com
 * erro/divergência explícita, nunca warning silencioso — e que o cron
 * (runDaily) emite captureException. Depois recompõe e volta a ok:true.
 */
import { AnalyticsRollupService } from '../../../src/analytics/analytics-rollup.service';
import { AnalyticsRollupSchedulerService } from '../../../src/analytics/analytics-rollup-scheduler.service';
import * as sentry from '../../../src/common/observability/sentry';
import { get, post, login, seedTenant, seedUser, seedHistorico, preLimparGate, backfillEsperar, limpar, AppDataSource, randomUUID } from '../gate11/_lib';

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const T = randomUUID();
  const masterId = randomUUID(), eMaster = `g115c-m-${masterId.slice(0, 8)}@x.test`;
  const svc = new AnalyticsRollupService({ manager: db } as never, { query: (s: string, p?: unknown[]) => db.query(s, p) } as never);

  try {
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedTenant(db, T, 'Corr');
    await seedUser(db, randomUUID(), `g115c-${T.slice(0, 8)}@x.test`, 'TENANT_ADMIN', T);
    await seedHistorico(db, T, 20_000, 200);
    await db.query('ANALYZE corridas');

    const tkM = await login(eMaster);
    await backfillEsperar(tkM!);

    // baseline: reconciliação limpa
    const base = await svc.reconciliar(T);
    ok('§8 baseline: reconciliação ok:true, 0 divergência', base.ok && base.divergencias.length === 0);

    // ── 1. LINHA ALTERADA (corridas_total inflado) ────────────────────
    const [alvo] = await db.query(
      `SELECT dia::text d, corridas_total ct FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia < now()::date ORDER BY dia LIMIT 1`, [T]);
    await db.query(`UPDATE analytics_rollup_diario SET corridas_total = corridas_total + 777 WHERE tenant_id=$1 AND dia=$2::date`, [T, alvo.d]);
    const c1 = await svc.reconciliar(T);
    ok('§8 linha alterada: reconciliar() detecta (ok:false)', c1.ok === false);
    const dTotal = c1.divergencias.find((x) => x.campo === 'corridas_total');
    ok('§8 linha alterada: divergência aponta corridas_total com delta = +777', !!dTotal && dTotal.delta === 777);
    // endpoint idem
    const httpRec = await get(`/analytics/rollup/reconciliacao?tenantId=${T}`, tkM!);
    ok('§8 linha alterada: GET /rollup/reconciliacao → 200 com ok:false + divergencias (não 200 vazio)',
      httpRec.status === 200 && httpRec.body?.data?.ok === false && httpRec.body.data.divergencias.length > 0);

    // ── 2. cron runDaily: reconciliação falha → captureException ───────
    const orig = sentry.captureException;
    let capturado: string | null = null;
    (sentry as { captureException: typeof sentry.captureException }).captureException = ((e: unknown) => {
      capturado = e instanceof Error ? e.message : String(e);
    }) as typeof sentry.captureException;
    const sched = new AnalyticsRollupSchedulerService(
      { add: async () => undefined } as never, svc,
      {} as never, {} as never, { bumpVersion: () => undefined } as never,
      { enabled: false, replicaLagSeconds: async () => null } as never,
      { recordAnalyticsHealth: () => undefined, recordAnalyticsSnapshotRefresh: () => undefined } as never,
    );
    // força a rede inteira a divergir (a linha de T está torta)
    await sched.runDaily().catch(() => {});
    (sentry as { captureException: typeof sentry.captureException }).captureException = orig;
    ok('§8 cron: runDaily() com rollup corrompido chama captureException (Sentry), não engole',
      capturado !== null && /RECONCILIA[ÇC][ÃA]O/i.test(capturado ?? ''));

    // ── 3. recompõe o dia → volta a ok:true ──────────────────────────
    await svc.recomputarDia(alvo.d, T);
    const c2 = await svc.reconciliar(T);
    ok('§8 auto-cura: recomputarDia restaura → reconciliação ok:true de novo', c2.ok === true);

    // ── 4. LINHA APAGADA ────────────────────────────────────────────
    await db.query(`DELETE FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia=$2::date`, [T, alvo.d]);
    const c3 = await svc.reconciliar(T);
    ok('§8 linha apagada: reconciliar() detecta o buraco (ok:false, rollup < origem)',
      c3.ok === false && c3.divergencias.some((x) => x.campo === 'corridas_total' && x.delta < 0));
    await svc.recomputarDia(alvo.d, T);

    // ── 5. RECEITA TORTA (centavos) ─────────────────────────────────
    await db.query(`UPDATE analytics_rollup_diario SET receita_bruta = receita_bruta + 0.03 WHERE tenant_id=$1 AND dia=$2::date`, [T, alvo.d]);
    const c4 = await svc.reconciliar(T);
    ok('§8 receita torta em R$ 0,03: reconciliar() detecta (tolerância 0,005, nunca "quase igual")',
      c4.ok === false && c4.divergencias.some((x) => x.campo === 'receita_bruta'));
    await svc.recomputarDia(alvo.d, T);

    const c5 = await svc.reconciliar(T);
    ok('§8 final: tudo recomposto → reconciliação ok:true', c5.ok === true);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await limpar(db, [T]);
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(96)}\n  GATE 11.5 · FASE 8 — CORRUPÇÃO CONTROLADA (${total} verificações)\n${'═'.repeat(96)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(96));
  console.log(`  ${all ? '🟢 DETECÇÃO AUTOMÁTICA · ERRO EXPLÍCITO + SENTRY · 0 WARNING SILENCIOSO · AUTO-CURA' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
