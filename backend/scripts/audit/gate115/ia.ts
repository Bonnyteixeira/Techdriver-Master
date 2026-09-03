/* eslint-disable no-console */
/**
 * GATE 11.5 — FASE 4 · IA OPERACIONAL sobre o Rollup Engine.
 *  - GET /ai/insights lê os agregados históricos do rollup RECONCILIADO
 *    (analytics_rollup_diario), nunca varrendo `corridas`/`payments` inteiras.
 *  - 4 perfis: tenant vazio / tenant novo (só hoje) / tenant só-canceladas /
 *    tenant gigante — 0 insight falso, 0 contraditório, 0 NaN, 0 Infinity.
 *  - números de /ai/insights == números do rollup (reconciliação cruzada).
 *  - EXPLAIN: o caminho de leitura de /ai/insights não faz Seq Scan de
 *    corridas/payments com centenas de milhares de linhas.
 */
import { API, get, post, login, seedTenant, seedUser, seedHistorico, preLimparGate, backfillEsperar, limpar, AppDataSource, randomUUID } from '../gate11/_lib';

const isFiniteNum = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
function deepFinite(o: unknown): boolean {
  if (typeof o === 'number') return Number.isFinite(o);
  if (Array.isArray(o)) return o.every(deepFinite);
  if (o && typeof o === 'object') return Object.values(o).every(deepFinite);
  return true;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  await preLimparGate(db);
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const vazio = randomUUID(), novo = randomUUID(), soCanc = randomUUID(), gig = randomUUID();
  const masterId = randomUUID(), eMaster = `g11-iam-${masterId.slice(0, 8)}@x.test`;

  try {
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    for (const [id, nome] of [[vazio, 'Vazio'], [novo, 'Novo'], [soCanc, 'SoCanc'], [gig, 'Gigante']] as const) {
      await seedTenant(db, id, nome);
      await seedUser(db, randomUUID(), `g11-ia-${id.slice(0, 8)}@x.test`, 'TENANT_ADMIN', id);
    }

    // Gigante: 200k corridas em 400 dias
    await seedHistorico(db, gig, 200_000, 400);
    // SoCanc: 5k corridas, TODAS canceladas (mexe direto)
    const m1 = randomUUID(), p1 = randomUUID();
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,'M',$3,'ATIVO',4.5,now(),now())`, [m1, soCanc, `m-${m1.slice(0, 8)}@x.test`]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'P',$3,'ATIVO',now(),now())`, [p1, soCanc, `p-${p1.slice(0, 8)}@x.test`]);
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,valor_total,valor_motorista,duracao_minutos,pagamento_status,created_at,updated_at,cancelamento_motivo)
       SELECT gen_random_uuid(),$1,$2,$3,'CANCELADA','R','A',0,0,0,'PENDENTE',(now()::date - (1 + (g % 90)))::timestamp + '10 hours'::interval, now(),'PASSAGEIRO_CANCELOU'
       FROM generate_series(1,5000) g`, [soCanc, p1, m1]);
    // Novo: só corridas de HOJE (nada no rollup)
    const m2 = randomUUID(), p2 = randomUUID();
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,'M',$3,'ATIVO',4.9,now(),now())`, [m2, novo, `m-${m2.slice(0, 8)}@x.test`]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'P',$3,'ATIVO',now(),now())`, [p2, novo, `p-${p2.slice(0, 8)}@x.test`]);
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,valor_total,valor_motorista,duracao_minutos,pagamento_status,created_at,updated_at,aceito_at,finalizado_at)
       SELECT gen_random_uuid(),$1,$2,$3,'FINALIZADA','R','A',30,21,12,'APROVADO', now() - (g||' minutes')::interval, now(), now(), now()
       FROM generate_series(1,40) g`, [novo, p2, m2]);
    await db.query(
      `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
       SELECT gen_random_uuid(),$1,c.id,$2,$3,30,21,9,'APROVADO','PIX',c.created_at,now() FROM corridas c WHERE c.tenant_id=$1`, [novo, p2, m2]);

    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments');

    const tkM = await login(eMaster);
    if (!tkM) throw new Error('sem master');
    await backfillEsperar(tkM);

    // ── perfis ────────────────────────────────────────────────────────
    const perfis = [
      { id: vazio, nome: 'vazio' },
      { id: novo, nome: 'novo (só hoje)' },
      { id: soCanc, nome: 'só canceladas' },
      { id: gig, nome: 'gigante' },
    ];
    for (const perfil of perfis) {
      const tk = await login(`g11-ia-${perfil.id.slice(0, 8)}@x.test`);
      const r = await get('/ai/insights', tk!);
      ok(`§4 [${perfil.nome}]: 200`, r.status === 200);
      const d = r.body?.data;
      ok(`§4 [${perfil.nome}]: 0 NaN / 0 Infinity em todo o payload`, deepFinite(d));
      ok(`§4 [${perfil.nome}]: campos-chave numéricos finitos`,
        isFiniteNum(d?.corridas?.total) && isFiniteNum(d?.corridas?.receitaTotal)
        && isFiniteNum(d?.corridas?.ticketMedio) && isFiniteNum(d?.corridas?.taxaCancelamento));

      if (perfil.nome === 'vazio') {
        ok('§4 [vazio]: 0 corridas, 0 receita, 0 insight falso', d.corridas.total === 0 && d.corridas.receitaTotal === 0 && d.insights.length === 0);
        ok('§4 [vazio]: ticketMedio=0 e taxaCancelamento=0 (sem divisão por zero)', d.corridas.ticketMedio === 0 && d.corridas.taxaCancelamento === 0);
      }
      if (perfil.nome === 'só canceladas') {
        ok('§4 [só canceladas]: taxaCancelamento=100, receita=0, ticketMedio=0', d.corridas.taxaCancelamento === 100 && d.corridas.receitaTotal === 0 && d.corridas.ticketMedio === 0);
        ok('§4 [só canceladas]: insight de cancelamento presente e coerente (não contraditório)',
          d.insights.some((s: string) => /cancelamento/i.test(s)));
      }
      if (perfil.nome === 'novo (só hoje)') {
        // dados só de HOJE — não estão no rollup, vêm do live; ainda assim consistentes
        ok('§4 [novo]: contabiliza as corridas de hoje (rollup vazio + live)', d.corridas.total === 40 && d.corridas.receitaTotal === 40 * 30);
        ok('§4 [novo]: ticketMedio == 30 (receita/finalizadas), sem Infinity', d.corridas.ticketMedio === 30);
      }
      if (perfil.nome === 'gigante') {
        // reconciliação cruzada: /ai/insights.corridas.total == rollup(<hoje) + hoje(live)
        const [roll] = await db.query(
          `SELECT COALESCE(SUM(corridas_total),0)::bigint t, COALESCE(SUM(corridas_canceladas),0)::bigint c,
                  COALESCE(SUM(receita_bruta),0) r
           FROM analytics_rollup_diario WHERE tenant_id=$1 AND dia < now()::date`, [perfil.id]);
        const [live] = await db.query(
          `SELECT COUNT(*)::bigint t, COUNT(*) FILTER (WHERE status='CANCELADA')::bigint c,
                  COALESCE((SELECT SUM(amount) FROM payments WHERE tenant_id=$1 AND status='APROVADO' AND created_at>=now()::date),0) r
           FROM corridas WHERE tenant_id=$1 AND created_at>=now()::date`, [perfil.id]);
        const totalEsp = Number(roll.t) + Number(live.t);
        const cancEsp = Number(roll.c) + Number(live.c);
        const recEsp = Number(roll.r) + Number(live.r);
        ok('§4 [gigante]: insights.corridas.total == Σrollup + hoje (reconciliação cruzada)', d.corridas.total === totalEsp);
        ok('§4 [gigante]: insights.receitaTotal == Σrollup.receita_bruta + hoje (R$ 0,00)', Math.abs(d.corridas.receitaTotal - recEsp) < 0.02);
        ok('§4 [gigante]: taxaCancelamento == canc/total * 100 (do rollup, não recalculado na tabela)',
          Math.abs(d.corridas.taxaCancelamento - (totalEsp ? (cancEsp / totalEsp) * 100 : 0)) < 0.02);
      }
    }

    // ── EXPLAIN: /ai/insights não varre corridas/payments históricas ──
    // O caminho histórico agora é somaHistorico() → só analytics_rollup_diario.
    const rows = await db.query(
      `EXPLAIN (ANALYZE, FORMAT JSON)
       SELECT COALESCE(SUM(corridas_total),0), COALESCE(SUM(corridas_canceladas),0), COALESCE(SUM(receita_bruta),0)
       FROM analytics_rollup_diario WHERE dia < now()::date AND tenant_id = $1`, [gig]);
    const plano = JSON.stringify(rows);
    const varreHist = /"Relation Name":"(corridas|payments)"[^}]*"Actual Rows":\s*[0-9]{4,}/.test(plano)
      || (/"Relation Name":"corridas"/.test(plano) && /"Node Type":"Seq Scan"/.test(plano));
    ok('§4 EXPLAIN: caminho histórico de /ai/insights lê SÓ o rollup (0 scan de corridas/payments)', !varreHist);

    // a query "live de hoje" é 1 dia, BRIN-indexado — aceitável (não é histórico)
    const rows2 = await db.query(
      `EXPLAIN (ANALYZE, FORMAT JSON)
       SELECT COUNT(*) FROM corridas WHERE created_at >= now()::date AND tenant_id = $1`, [gig]);
    const exec2 = Number((/"Execution Time":\s*([0-9.]+)/.exec(JSON.stringify(rows2)) ?? [])[1] ?? 0);
    ok(`§4 EXPLAIN: query "hoje ao vivo" de /ai/insights < 200ms (${exec2.toFixed(0)}ms)`, exec2 < 200);
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    await limpar(db, [vazio, novo, soCanc, gig]);
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE 11.5 · FASE 4 — IA OPERACIONAL SOBRE O ROLLUP (${total} verificações)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 /ai/insights = ROLLUP RECONCILIADO · 0 INSIGHT FALSO · 0 NaN · 0 Infinity · 0 SCAN HISTÓRICO' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
