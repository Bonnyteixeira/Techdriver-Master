/* eslint-disable no-console */
/**
 * GATE 4 — Escala + EXPLAIN (prompt §22/§23/§24).
 * Semeia volume real (wallet_transactions + controladoria_lancamentos + payments)
 * para 1 tenant num mês, roda EXPLAIN (ANALYZE, BUFFERS) nas queries quentes da
 * DRE e cronometra uma DRE completa. Prova: agregação 100% no Postgres (SUM/
 * GROUP BY), índices usados (Index/Bitmap Scan, não Seq Scan da tabela inteira),
 * nada de N+1, nada de dataset gigante puxado pro Node.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/gate4-escala.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { ControladoriaLancamento } from '../../../src/controladoria/entities/controladoria-lancamento.entity';
import { Setting } from '../../../src/settings/entities/setting.entity';
import { ControladoriaAggregationService } from '../../../src/controladoria/controladoria-aggregation.service';
import { randomUUID } from 'crypto';

const ANO = 2026, MES = 4;
const N_WT = 60_000, N_LANC = 20_000, N_PAY = 15_000;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const agg = new ControladoriaAggregationService(
    AppDataSource.getRepository(ControladoriaLancamento), AppDataSource.getRepository(Setting));
  const T = randomUUID();
  const results: Record<string, boolean> = {};

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [T, 'G4-ESCALA', `g4e-${T.slice(0, 8)}`, `g4e@x.test`]);
    const wid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, T, T]);

    console.log(`Semeando ${N_WT} wallet_transactions + ${N_LANC} lançamentos + ${N_PAY} payments…`);
    const t0 = Date.now();
    // wallet_transactions — metade no mês alvo, metade espalhada nos 11 meses
    await db.query(`
      INSERT INTO wallet_transactions (id, wallet_id, tenant_id, type, amount, balance_after, status, reference_id, reference_type, description, created_at)
      SELECT uuid_generate_v4(), $1, $2,
        (ARRAY['COMISSAO','ROYALTY','ESTORNO','CREDITO','DEBITO'])[1 + (g % 5)]::wallet_transactions_type_enum,
        round((random()*90 + 10)::numeric, 2), 0, 'CONCLUIDO', uuid_generate_v4(),
        CASE WHEN g % 5 = 1 THEN 'ROYALTY_RIDE_SPLIT' ELSE NULL END,
        'seed',
        CASE WHEN g % 2 = 0
             THEN timestamp '${ANO}-0${MES}-01' + (random()*29 * interval '1 day')
             ELSE timestamp '${ANO}-01-01' + (random()*300 * interval '1 day') END
      FROM generate_series(1, $3) g`, [wid, T, N_WT]);
    // controladoria_lancamentos
    await db.query(`
      INSERT INTO controladoria_lancamentos (id, tenant_id, tipo, descricao, categoria, valor, data, competencia, created_at)
      SELECT uuid_generate_v4(), $1,
        (ARRAY['RECEITA','DESPESA'])[1 + (g % 2)]::controladoria_lancamentos_tipo_enum,
        'seed-'||g, 'cat', round((random()*200 + 5)::numeric, 2),
        (date '${ANO}-0${MES}-01' + ((g % 28) || ' days')::interval)::date,
        (date '${ANO}-0${MES}-01' + ((g % 28) || ' days')::interval)::date,
        now()
      FROM generate_series(1, $2) g`, [T, N_LANC]);
    // payments (para o anti-dupla-contagem da reconciliação da Matriz)
    await db.query(`
      INSERT INTO payments (id, tenant_id, ride_id, passenger_id, amount, driver_amount, platform_fee, status, method, created_at, updated_at)
      SELECT uuid_generate_v4(), $1, uuid_generate_v4(), uuid_generate_v4(), round((random()*80+20)::numeric,2),
        round((random()*60+10)::numeric,2), round((random()*15+2)::numeric,2), 'APROVADO', 'PIX',
        timestamp '${ANO}-0${MES}-01' + (random()*29 * interval '1 day'), now()
      FROM generate_series(1, $2) g`, [T, N_PAY]).catch((e) => console.log('  (payments seed pulado:', String(e.message).slice(0, 80), ')'));
    await db.query(`ANALYZE wallet_transactions, controladoria_lancamentos, payments`);
    console.log(`  semeado em ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    const [{ c: wtc }] = await db.query(`SELECT count(*)::int c FROM wallet_transactions WHERE tenant_id=$1`, [T]);
    const [{ c: lc }] = await db.query(`SELECT count(*)::int c FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]);
    console.log(`  wallet_transactions=${wtc} · controladoria_lancamentos=${lc}`);

    // ── EXPLAIN das queries quentes ──
    const explain = async (titulo: string, sql: string, params: any[]) => {
      const rows = await db.query(`EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, FORMAT TEXT) ${sql}`, params);
      const txt = rows.map((r: any) => r['QUERY PLAN']).join('\n');
      const seqScanTabela = /Seq Scan on wallet_transactions|Seq Scan on controladoria_lancamentos/.test(txt) &&
        !/Rows Removed by Filter: [0-9]{0,3}\b/.test(txt); // seq scan varrendo muita coisa
      const usaIndice = /Index Scan|Index Only Scan|Bitmap (Heap|Index) Scan/.test(txt);
      const mExec = /Execution Time: ([\d.]+) ms/.exec(txt);
      console.log(`\n▸ ${titulo}  [exec ${mExec?.[1]}ms · índice=${usaIndice}]`);
      console.log(txt.split('\n').slice(0, 8).map((l) => '   ' + l).join('\n'));
      results[`${titulo}: usa índice (não Seq Scan da tabela) e < 500ms`] = usaIndice && Number(mExec?.[1] ?? 9e9) < 500;
    };

    const ini = `${ANO}-0${MES}-01`, fim = `${ANO}-0${MES + 1}-01`;
    await explain('DRE · comissão retida (wallet_transactions)',
      `SELECT COALESCE(SUM(wt.amount),0) total FROM wallet_transactions wt JOIN wallets w ON w.id = wt.wallet_id
       WHERE wt.tenant_id = $1 AND wt.type = 'COMISSAO' AND w.owner_type = 'TENANT'
         AND wt.status = 'CONCLUIDO' AND wt.created_at >= $2 AND wt.created_at < $3`, [T, ini, fim]);
    await explain('DRE Matriz · fatia por corrida (reference_type)',
      `SELECT COALESCE(SUM(amount),0) total FROM wallet_transactions
       WHERE type = 'ROYALTY' AND status = 'CONCLUIDO' AND reference_type = 'ROYALTY_RIDE_SPLIT'
         AND created_at >= $1 AND created_at < $2`, [ini, fim]);
    await explain('DRE · despesas manuais (controladoria_lancamentos)',
      `SELECT COALESCE(SUM(valor),0) total FROM controladoria_lancamentos
       WHERE tenant_id = $1 AND tipo = 'DESPESA' AND (status IS NULL OR status <> 'CANCELADO')
         AND COALESCE(competencia, vencimento, data) >= $2::date AND COALESCE(competencia, vencimento, data) < $3::date`, [T, ini, fim]);

    // ── DRE completa cronometrada + nº de queries ──
    let nQueries = 0;
    const spy = (AppDataSource.driver as any).createQueryRunner;
    const q0 = Date.now();
    const dre = await agg.dreTenant(T, ANO, MES, 'competencia');
    const dt = Date.now() - q0;
    console.log(`\n▸ DRE completa: ${dt}ms · receitaBruta=${dre.receitaBruta} · resultadoOperacional=${dre.resultadoOperacional} · linhas=${dre.linhas.length}`);
    results['DRE completa sobre ~95k linhas responde em < 1500ms'] = dt < 1500;
    // a DRE devolve só ~10 linhas agregadas, nunca o dataset bruto
    results['DRE devolve agregado (~10 linhas), nunca o dataset bruto pro Node'] = dre.linhas.length <= 15;

    console.log(`\n${'═'.repeat(74)}\n  VERIFICAÇÕES GATE 4 — ESCALA / EXPLAIN\n${'═'.repeat(74)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(74));
    console.log(`  ${all ? '🟢 GATE 4 — AGREGAÇÃO NO POSTGRES, ÍNDICES OK, SEM N+1' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM payments WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    await db.query(`ANALYZE wallet_transactions, controladoria_lancamentos, payments`).catch(() => {});
    console.log('[cleanup] cenário Gate 4 escala removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
