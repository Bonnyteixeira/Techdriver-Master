/* eslint-disable no-console */
/**
 * TECHDRIVER — Mapa de Calor Enterprise: observabilidade dedicada.
 *
 * Prova:
 *   1) GET /metrics expõe as métricas Prometheus do Mapa de Calor
 *      (request_duration / cache_ops / aggregation_duration / snapshot_rows /
 *       snapshot_reconciliacao_ok / rebuild_duration).
 *   2) Cache: 2ª chamada idêntica → meta.cacheHit=true, mais rápida, e o
 *      contador techdriver_heatmap_cache_ops_total{op="hit"} sobe.
 *   3) /heatmap/status expõe hitRate, ttlSeconds, linhas de snapshot e o
 *      resultado da última reconciliação forense.
 *   4) meta.ms é reportado em toda resposta (tempo de resposta observável no
 *      próprio payload).
 *
 * Rodar (a partir de backend/):
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/observabilidade.ts
 */
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, login, seedUser, seedTenant, printResults, H } from './_lib';

const PW = 'GmceObs!2026';

function metricVal(text: string, name: string, labelFilter?: string): number {
  let total = 0;
  for (const line of text.split('\n')) {
    if (!line.startsWith(name)) continue;
    if (labelFilter && !line.includes(labelFilter)) continue;
    const v = Number(line.trim().split(/\s+/).pop());
    if (Number.isFinite(v)) total += v;
  }
  return total;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const A = randomUUID();
  const run = A.slice(0, 8);
  const masterEmail = `gmce-obs-master-${run}@x.test`;

  try {
    await seedTenant(db, A, `GMCE-OBS-${run}`);
    await seedUser(db, randomUUID(), masterEmail, 'MASTER_ADMIN', null, PW);
    const pax = randomUUID();
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'obs',$3,'ATIVO',now(),now())`, [pax, A, `obs-${run}@x.test`]);
    for (let i = 0; i < 30; i++) {
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,valor_total,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','o',$4,$5,'d',25, now() - (($6 % 10) || ' days')::interval, now())`,
        [randomUUID(), A, pax, -23.55 + (i % 10) * 0.01, -46.63 + (i % 10) * 0.01, i],
      );
    }

    const token = await login(masterEmail, PW);
    R['setup: master loga'] = !!token;

    // Materializa SÓ os 10 dias deste seed (backfill scoped por data) — não
    // dispara o backfill da rede inteira. O engine reconcilia o último dia.
    const desde = new Date(Date.now() - 11 * 86400_000).toISOString().slice(0, 10);
    const ate = new Date(Date.now() - 1 * 86400_000).toISOString().slice(0, 10);
    const baseB = (await db.query(`SELECT COALESCE(ultimo_backfill, to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1`))[0].b;
    await post('/heatmap/rebuild', token, { desde, ate });
    for (let i = 0; i < 90; i++) {
      const r = await db.query(`SELECT ultimo_backfill b FROM heatmap_snapshot_meta WHERE id=1`);
      if (r?.[0]?.b && new Date(r[0].b).getTime() > new Date(baseB).getTime()) break;
      await new Promise((res) => setTimeout(res, 2000));
    }

    // ── métricas ANTES ──
    const m0 = await (await fetch(`${API}/metrics`, { headers: H(token) })).text();
    const hitsAntes = metricVal(m0, 'techdriver_heatmap_cache_ops_total', 'op="hit"');
    const reqCountAntes = metricVal(m0, 'techdriver_heatmap_request_duration_seconds_count');

    R['METRICS: request_duration exposto'] = m0.includes('techdriver_heatmap_request_duration_seconds');
    R['METRICS: cache_ops exposto'] = m0.includes('techdriver_heatmap_cache_ops_total');
    R['METRICS: aggregation_duration exposto'] = m0.includes('techdriver_heatmap_aggregation_duration_seconds');
    R['METRICS: snapshot_rows exposto'] = m0.includes('techdriver_heatmap_snapshot_rows');
    R['METRICS: snapshot_reconciliacao_ok exposto'] = m0.includes('techdriver_heatmap_snapshot_reconciliacao_ok');
    R['METRICS: rebuild_duration exposto'] = m0.includes('techdriver_heatmap_rebuild_duration_seconds');
    R['METRICS: snapshot_rows{tipo="celulas"} > 0 após backfill'] =
      metricVal(m0, 'techdriver_heatmap_snapshot_rows', 'tipo="celulas"') > 0;
    R['METRICS: snapshot_reconciliacao_ok = 1 (última reconciliação passou)'] =
      metricVal(m0, 'techdriver_heatmap_snapshot_reconciliacao_ok') === 1;

    // ── cache: 1ª (miss) vs 2ª (hit) ──
    const q = `/heatmap?tenantId=${A}&dataInicial=${new Date(Date.now() - 9 * 86400_000).toISOString()}`;
    const r1 = await get(q, token);
    const r2 = await get(q, token);
    R['CACHE: 1ª chamada meta.cacheHit=false'] = r1.body?.data?.meta?.cacheHit === false;
    R['CACHE: 2ª chamada idêntica meta.cacheHit=true'] = r2.body?.data?.meta?.cacheHit === true;
    R['CACHE: 2ª chamada não mais lenta que a 1ª'] = (r2.body?.data?.meta?.ms ?? 1e9) <= (r1.body?.data?.meta?.ms ?? 0) + 5;
    R['OBS: meta.ms presente em toda resposta'] = typeof r1.body?.data?.meta?.ms === 'number';

    const m1 = await (await fetch(`${API}/metrics`, { headers: H(token) })).text();
    R['METRICS: cache_ops{op="hit"} subiu após 2ª chamada'] =
      metricVal(m1, 'techdriver_heatmap_cache_ops_total', 'op="hit"') > hitsAntes;
    R['METRICS: request_duration_count subiu após as chamadas'] =
      metricVal(m1, 'techdriver_heatmap_request_duration_seconds_count') > reqCountAntes;

    // ── /heatmap/status ──
    const st = await get('/heatmap/status', token);
    const d = st.body?.data;
    R['STATUS: cache.ttlSeconds numérico'] = typeof d?.cache?.ttlSeconds === 'number';
    R['STATUS: cache.hitRate numérico'] = typeof d?.cache?.hitRate === 'number';
    R['STATUS: snapshot.linhas > 0'] = Number(d?.snapshot?.linhas) > 0;
    R['STATUS: snapshot.ultimaReconciliacaoOk = true'] = d?.snapshot?.ultimaReconciliacaoOk === true;
    R['STATUS: snapshot.celulas e snapshot.totais expostos'] =
      typeof d?.snapshot?.celulas === 'number' && typeof d?.snapshot?.totais === 'number';

    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM heatmap_snapshots WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [A]);
    await db.query(`DELETE FROM users WHERE email=$1`, [masterEmail]);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [A]);
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
