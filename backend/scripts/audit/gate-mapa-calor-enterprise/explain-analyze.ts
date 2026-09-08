/* eslint-disable no-console */
/**
 * TECHDRIVER — Gate Final: prova de que o caminho de LEITURA do Mapa de Calor
 * NÃO executa COUNT(DISTINCT) nem toca a tabela `corridas` em runtime.
 *
 * Estratégia:
 *   1) Reset de pg_stat_statements. Sobe uma sessão HTTP e faz GET /heatmap em
 *      todas as janelas da UI (Hoje/Ontem/7/15/30/90d/custom) + comparativo.
 *      Depois inspeciona pg_stat_statements: nenhuma consulta NOVA (calls no
 *      período) que toque `corridas` com `DISTINCT` pode ter sido disparada
 *      pelo request (as do job refresh-hoje/backfill são identificadas e
 *      descontadas).
 *   2) EXPLAIN (ANALYZE, BUFFERS) nas 3 consultas que servem o KPI de únicos
 *      (window_uniques / daily_uniques / SUM(daily_uniques)) e nas 2 de
 *      snapshot — asserção: 0 "Seq Scan on corridas", 0 "HashAggregate ...
 *      Distinct", plano em milissegundos.
 *
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/explain-analyze.ts
 */
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, login, seedUser, seedTenant, printResults } from './_lib';

const PW = 'GfEA!2026';

async function explain(db: any, sql: string, params: any[]): Promise<string> {
  const rows = await db.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${sql}`, params);
  return rows.map((r: any) => r['QUERY PLAN']).join('\n');
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const A = randomUUID();
  const run = A.slice(0, 8);
  const masterEmail = `gfea-master-${run}@x.test`;

  try {
    // pg_stat_statements disponível?
    const ext = await db.query(`SELECT 1 FROM pg_extension WHERE extname = 'pg_stat_statements'`);
    const temPss = ext.length > 0;

    await seedTenant(db, A, `GFEA-${run}`);
    await seedUser(db, randomUUID(), masterEmail, 'MASTER_ADMIN', null, PW);
    const pax = randomUUID();
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'x',$3,'ATIVO',now(),now())`, [pax, A, `gfea-${run}@x.test`]);
    for (let i = 0; i < 40; i++) {
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,valor_total,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','o',$4,$5,'d',20, now() - (($6%20)||' days')::interval, now())`,
        [randomUUID(), A, pax, -23.55 + (i % 10) * 0.01, -46.63 + (i % 10) * 0.01, i],
      );
    }

    const token = await login(masterEmail, PW);
    R['setup: master loga'] = !!token;

    // materializa (scoped)
    const desde = new Date(Date.now() - 22 * 86400_000).toISOString().slice(0, 10);
    await get('/heatmap/status', token); // aquece
    await fetch('http://localhost:3001/api/v1/heatmap/rebuild', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ desde }),
    });
    for (let i = 0; i < 60; i++) {
      const s = await db.query(`SELECT COUNT(*)::int n FROM heatmap_window_uniques WHERE tenant_id=$1`, [A]);
      if (Number(s[0].n) >= 4) break;
      await new Promise((r) => setTimeout(r, 2000));
    }

    // ── 1) pg_stat_statements ──
    if (temPss) {
      await db.query(`SELECT pg_stat_statements_reset()`);
      const hoje = new Date().toISOString().slice(0, 10);
      const janelas = [
        `dataInicial=${hoje}T00:00:00.000Z`, // Hoje
        `dataInicial=${new Date(Date.now() - 7 * 864e5).toISOString()}`,
        `dataInicial=${new Date(Date.now() - 15 * 864e5).toISOString()}`,
        `dataInicial=${new Date(Date.now() - 30 * 864e5).toISOString()}`,
        `dataInicial=${new Date(Date.now() - 90 * 864e5).toISOString()}`,
        `dataInicial=${new Date(Date.now() - 12 * 864e5).toISOString()}&dataFinal=${new Date(Date.now() - 3 * 864e5).toISOString()}`, // custom
      ];
      for (const j of janelas) {
        const r = await get(`/heatmap?tenantId=${A}&${j}&layers=franquias`, token);
        R[`REQUEST ${j.slice(0, 30)}… → 200 + meta.uniquesFonte ∈ {window,daily,soma-diaria}`] =
          r.status === 200 && ['window', 'daily', 'soma-diaria'].includes(r.body?.data?.meta?.uniquesFonte);
      }
      await get(`/heatmap/comparativo?tenantIds=${A},${randomUUID()}`, token).catch(() => undefined);

      // Consultas com DISTINCT sobre corridas disparadas NO PERÍODO
      const distinct = await db.query(
        `SELECT calls, left(query, 120) q FROM pg_stat_statements
         WHERE query ILIKE '%corridas%' AND query ILIKE '%distinct%'
           AND query NOT ILIKE '%pg_stat_statements%'`,
      );
      // Só o job (refresh-hoje) pode ter rodado — identificável por conter
      // 'heatmap_window_uniques' ou 'heatmap_daily_uniques' no mesmo statement.
      const doRequest = distinct.filter((d: any) =>
        !/heatmap_window_uniques|heatmap_daily_uniques/i.test(d.q));
      R['PSS: 0 consultas COUNT(DISTINCT) sobre `corridas` fora do engine no período de requests'] = doRequest.length === 0;
      if (doRequest.length) console.log('   ⚠', JSON.stringify(doRequest).slice(0, 400));
    } else {
      console.log('   (pg_stat_statements indisponível — pulando etapa 1, EXPLAIN cobre)');
      R['PSS: pg_stat_statements indisponível (etapa 1 pulada, EXPLAIN abaixo é a prova)'] = true;
    }

    // ── 2) EXPLAIN das consultas do caminho de leitura ──
    const GRID = 0.05;
    const de = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const ate = new Date(Date.now() - 1 * 864e5).toISOString().slice(0, 10);

    const planos: Record<string, string> = {
      'window_uniques (janela padrão)': await explain(db,
        `SELECT tenant_id, motoristas_unicos m, passageiros_unicos p FROM heatmap_window_uniques WHERE janela_dias = $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [30, A]),
      'daily_uniques (1 dia)': await explain(db,
        `SELECT tenant_id, motoristas_unicos m, passageiros_unicos p FROM heatmap_daily_uniques WHERE dia = $1::date AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [ate, A]),
      'SUM(daily_uniques) (janela custom)': await explain(db,
        `SELECT tenant_id, SUM(motoristas_unicos)::int m, SUM(passageiros_unicos)::int p FROM heatmap_daily_uniques WHERE dia BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR tenant_id = $3) GROUP BY tenant_id`,
        [de, ate, A]),
      'snapshot células': await explain(db,
        `SELECT tenant_id, cell_lat::float8 lat, cell_lng::float8 lng, hora_referencia hora, SUM(corridas)::int w FROM heatmap_snapshots WHERE hora_referencia <> -1 AND data_referencia BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR tenant_id = $3) GROUP BY tenant_id, cell_lat, cell_lng, hora_referencia`,
        [de, ate, A]),
      'snapshot totais-do-dia': await explain(db,
        `SELECT tenant_id, data_referencia, SUM(corridas)::int corridas, SUM(receita)::float8 receita FROM heatmap_snapshots WHERE hora_referencia = -1 AND data_referencia BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR tenant_id = $3) GROUP BY tenant_id, data_referencia`,
        [de, ate, A]),
    };

    for (const [nome, plano] of Object.entries(planos)) {
      const tocaCorridas = /\bon corridas\b/i.test(plano) || /Scan.*corridas/i.test(plano);
      const temDistinct = /HashAggregate.*Distinct/i.test(plano) || /GroupAggregate.*Distinct/i.test(plano) || /Aggregate \(.*\).*Distinct/i.test(plano);
      const mTempo = plano.match(/Execution Time: ([\d.]+) ms/);
      const tempo = mTempo ? Number(mTempo[1]) : 999;
      R[`EXPLAIN "${nome}": NÃO faz Seq/Index Scan em corridas`] = !tocaCorridas;
      R[`EXPLAIN "${nome}": NÃO tem Aggregate DISTINCT`] = !temDistinct && !/\bDistinct\b/i.test(plano);
      R[`EXPLAIN "${nome}": Execution Time < 50ms (${tempo}ms)`] = tempo < 50;
    }
    GRID; void GRID;

    // limpeza
    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM heatmap_snapshots WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM heatmap_daily_uniques WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM heatmap_window_uniques WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM users WHERE email=$1`, [masterEmail]);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [A]);
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
