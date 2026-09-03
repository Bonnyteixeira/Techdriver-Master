/* eslint-disable no-console */
/**
 * GATE 11 — FASE 6 · concorrência.
 * Enquanto o rollup de um dia é recomputado repetidamente, novas corridas /
 * pagamentos / cancelamentos entram nesse MESMO dia. Valida:
 *  - sem deadlock (nenhuma query aborta com 40P01)
 *  - sem dupla contagem / perda de evento: após a poeira baixar, um recompute
 *    final do dia bate EXATAMENTE com SUM(corridas/payments) daquele dia
 *  - N recomputes concorrentes do mesmo dia → estado final consistente (1 linha)
 */
import { AnalyticsRollupService } from '../../../src/analytics/analytics-rollup.service';
import { seedTenant, seedUser, preLimparGate, limpar, AppDataSource, randomUUID } from './_lib';

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const T = randomUUID();
  // dia alvo: ONTEM (fechado o suficiente para o backfill, mas ainda mexível no teste)
  const dia = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  // instancia o service direto (mesma conexão do harness)
  const svc = new AnalyticsRollupService({ manager: db } as never, { query: (s: string, p?: unknown[]) => db.query(s, p) } as never);

  const mot = randomUUID(), pax = randomUUID();
  const inserirCorrida = async (status: string, valor: number) => {
    const cid = randomUUID();
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,
         valor_total,valor_motorista,duracao_minutos,pagamento_status,created_at,updated_at,finalizado_at)
       VALUES ($1,$2,$3,$4,$5::corridas_status_enum,'R','A',$6,$7,15,'PENDENTE',$8::timestamp + interval '10 hours', now(),
         CASE WHEN $5='FINALIZADA' THEN $8::timestamp + interval '10 hours 25 min' ELSE NULL END)`,
      [cid, T, pax, mot, status, valor, valor * 0.7, dia]);
    if (status === 'FINALIZADA') {
      await db.query(
        `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
         VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7,'APROVADO','PIX',$8::timestamp + interval '10 hours', now())`,
        [T, cid, pax, mot, valor, valor * 0.7, valor * 0.3, dia]);
    }
    return cid;
  };

  let deadlocks = 0;

  try {
    await seedTenant(db, T, 'Conc');
    await seedUser(db, randomUUID(), `g11c-${T.slice(0, 8)}@x.test`, 'TENANT_ADMIN', T);
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,'M',$3,'ATIVO',4.5,now(),now())`, [mot, T, `m-${mot.slice(0, 8)}@x.test`]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'P',$3,'ATIVO',now(),now())`, [pax, T, `p-${pax.slice(0, 8)}@x.test`]);

    // estado inicial: 50 corridas no dia
    for (let i = 0; i < 50; i++) await inserirCorrida(i % 5 === 0 ? 'CANCELADA' : 'FINALIZADA', 40 + i);

    // ── tempestade: 20 recomputes concorrentes + inserções simultâneas ──
    console.log('  tempestade: 20 recomputes concorrentes do dia + 40 inserções/cancelamentos simultâneos...');
    const tarefas: Promise<unknown>[] = [];
    for (let i = 0; i < 20; i++) {
      tarefas.push(svc.recomputarDia(dia, T).catch((e: any) => { if (String(e?.code) === '40P01') deadlocks++; }));
    }
    for (let i = 0; i < 40; i++) {
      tarefas.push((async () => {
        await inserirCorrida(i % 4 === 0 ? 'CANCELADA' : 'FINALIZADA', 100 + i);
      })().catch((e: any) => { if (String(e?.code) === '40P01') deadlocks++; }));
    }
    await Promise.all(tarefas);
    ok('§6 concorrência: 0 deadlock (40P01) na tempestade', deadlocks === 0);

    // ── recompute final e reconciliação exata do dia ──────────────────
    await svc.recomputarDia(dia, T);
    const [roll] = await db.query(
      `SELECT corridas_total, corridas_finalizadas, corridas_canceladas, receita_bruta, receita_liquida,
              (SELECT COUNT(*) FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia=$2::date)::int linhas
       FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia=$2::date`, [T, dia]);
    const [src] = await db.query(
      `SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin, COUNT(*) FILTER (WHERE status='CANCELADA')::int can
       FROM corridas WHERE tenant_id=$1 AND created_at >= $2::date AND created_at < ($2::date + 1)`, [T, dia]);
    const [pay] = await db.query(
      `SELECT COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liq FROM payments
       WHERE tenant_id=$1 AND status='APROVADO' AND created_at >= $2::date AND created_at < ($2::date + 1)`, [T, dia]);

    ok('§6 concorrência: 1 única linha de rollup para (tenant, dia) — sem duplicata', Number(roll.linhas) === 1);
    ok('§6 concorrência: rollup.corridas_total == COUNT real do dia (sem dupla contagem / perda)', Number(roll.corridas_total) === Number(src.total));
    ok('§6 concorrência: rollup.finalizadas == FINALIZADA real', Number(roll.corridas_finalizadas) === Number(src.fin));
    ok('§6 concorrência: rollup.canceladas == CANCELADA real', Number(roll.corridas_canceladas) === Number(src.can));
    ok('§6 concorrência: rollup.receita_bruta == SUM payments do dia (ao centavo)', Math.abs(Number(roll.receita_bruta) - Number(pay.bruta)) < 0.005);
    ok('§6 concorrência: rollup.receita_liquida == SUM platform_fee do dia', Math.abs(Number(roll.receita_liquida) - Number(pay.liq)) < 0.005);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await limpar(db, [T]);
  }

  console.log(`\n${'═'.repeat(90)}\n  GATE 11 · ANALYTICS ROLLUP — CONCORRÊNCIA (FASE 6)\n${'═'.repeat(90)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(90));
  console.log(`  ${all ? '🟢 SEM DEADLOCK · SEM DUPLA CONTAGEM · SEM PERDA DE EVENTO · ESTADO FINAL EXATO' : '❌ FALHA DE CONCORRÊNCIA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
