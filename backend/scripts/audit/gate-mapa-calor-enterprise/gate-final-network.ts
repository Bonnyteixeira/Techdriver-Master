/* eslint-disable no-console */
/**
 * TECHDRIVER — Gate Final Mapa de Calor: prova real da correção do Achado 1
 * (heatmap_network_snapshots). Backfill via engine real (fila BullMQ real),
 * EXPLAIN ANALYZE das 3 queries novas do Modo 1, e medição P50/P95/P99 +
 * concorrência 10/20/50/100 dos 3 modos — no tier de franquias já semeado.
 *
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/gate-final-network.ts
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, login, seedUser, percentil } from './_lib';

const PW = 'GateFinal5k!2026';
const OUT = path.join(__dirname, 'gate-final-network-resultado.json');
const CONCS = [10, 20, 50, 100];

async function medir(label: string, q: string, token: string) {
  const serial: number[] = [];
  let erros = 0;
  for (let i = 0; i < 15; i++) {
    const t0 = performance.now();
    const r = await get(q, token);
    serial.push(performance.now() - t0);
    if (r.status !== 200) erros++;
  }
  serial.sort((a, b) => a - b);
  const porConc: Record<number, { p95: number; erros: number }> = {};
  for (const c of CONCS) {
    const batch = await Promise.all(Array.from({ length: c }, async () => {
      const t0 = performance.now();
      const r = await get(q, token);
      if (r.status !== 200) erros++;
      return { ms: performance.now() - t0, ok: r.status === 200 };
    }));
    const ms = batch.map((b) => b.ms).sort((a, b) => a - b);
    const errosConc = batch.filter((b) => !b.ok).length;
    porConc[c] = { p95: percentil(ms, 95), erros: errosConc };
  }
  const row = { p50: percentil(serial, 50), p95: percentil(serial, 95), p99: percentil(serial, 99), porConc, erros };
  console.log(`  ${label.padEnd(24)} p50=${row.p50.toFixed(0).padStart(5)} p95=${row.p95.toFixed(0).padStart(5)} p99=${row.p99.toFixed(0).padStart(6)}` +
    CONCS.map((c) => `  c${c}=${porConc[c].p95.toFixed(0).padStart(5)}`).join(''));
  return row;
}

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query(`SET statement_timeout = 0`);
  const db = { query: (sql: string, p?: any[]) => qr.query(sql, p) } as any;

  const masterEmail = `gfn-master-${randomUUID().slice(0, 8)}@x.test`;
  await seedUser(db, randomUUID(), masterEmail, 'MASTER_ADMIN', null, PW);
  const mfa: any = {};
  const token = await login(masterEmail, PW, { get: () => mfa.s, set: (s: string) => { mfa.s = s; } });

  const [{ mn, mx }] = await db.query(
    `SELECT MIN(c.created_at)::date::text AS mn, MAX(c.created_at)::date::text AS mx
     FROM corridas c JOIN tenants t ON t.id = c.tenant_id WHERE t.name LIKE 'GESC-%'`,
  );
  console.log(`Janela real das corridas GESC: ${mn} → ${mx}`);

  console.log('\n═══ BACKFILL (engine real, fila BullMQ) ═══');
  const baseB = new Date((await db.query(`SELECT COALESCE(ultimo_backfill,to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1`))[0].b).getTime();
  const t0 = performance.now();
  await post('/heatmap/rebuild', token, { desde: mn, ate: mx });
  let bfSecs = 0;
  for (let i = 0; i < 1800; i++) {
    const r = await db.query(`SELECT ultimo_backfill b FROM heatmap_snapshot_meta WHERE id=1`);
    if (r?.[0]?.b && new Date(r[0].b).getTime() > baseB) { bfSecs = (performance.now() - t0) / 1000; break; }
    await new Promise((res) => setTimeout(res, 2000));
  }
  console.log(`Backfill concluído em ${bfSecs.toFixed(0)}s`);

  const [netCounts] = await db.query(
    `SELECT count(*)::int total,
            count(*) FILTER (WHERE tenant_id IS NULL AND cell_lat IS NOT NULL)::int celulas_rede,
            count(*) FILTER (WHERE tenant_id IS NOT NULL AND hora_referencia=-1)::int tenant_dia,
            count(*) FILTER (WHERE tenant_id IS NOT NULL AND hora_referencia>=0)::int tenant_hora
     FROM heatmap_network_snapshots`,
  );
  console.log('heatmap_network_snapshots:', netCounts);

  console.log('\n═══ RECONCILIAÇÃO DE REDE (dia fechado) ═══');
  const diaFechado = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
  const snap = await db.query(`SELECT COALESCE(SUM(corridas),0)::int c FROM heatmap_network_snapshots WHERE tenant_id IS NULL AND hora_referencia=-1 AND data_referencia=$1::date`, [diaFechado]);
  const live = await db.query(`SELECT COUNT(*)::int c FROM corridas WHERE created_at >= $1::date AND created_at < ($1::date + interval '1 day') AND origem_lat IS NOT NULL AND origem_lng IS NOT NULL`, [diaFechado]);
  const reconciliacaoOk = Number(snap[0].c) === Number(live[0].c);
  console.log(`  dia ${diaFechado}: snapshot=${snap[0].c} vivo=${live[0].c} → ${reconciliacaoOk ? '✅ bate ao centavo' : '❌ DIVERGE'}`);

  console.log('\n═══ EXPLAIN ANALYZE — Modo 1 (rede) ═══');
  const explains: Record<string, string> = {};
  const qCelulas = `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT cell_lat::float8 lat, cell_lng::float8 lng, SUM(corridas)::int w FROM heatmap_network_snapshots WHERE tenant_id IS NULL AND cell_lat IS NOT NULL AND data_referencia BETWEEN '${mn}' AND '${mx}' GROUP BY cell_lat, cell_lng`;
  const qTot = `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT tenant_id, corridas, corridas_finalizadas, corridas_canceladas, receita, centro_lat_soma, centro_lng_soma, centro_peso FROM heatmap_network_snapshots WHERE tenant_id IS NOT NULL AND hora_referencia=-1 AND data_referencia BETWEEN '${mn}' AND '${mx}'`;
  const qHora = `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) SELECT tenant_id, hora_referencia, SUM(corridas)::int total FROM heatmap_network_snapshots WHERE tenant_id IS NOT NULL AND hora_referencia BETWEEN 0 AND 23 AND data_referencia BETWEEN '${mn}' AND '${mx}' GROUP BY tenant_id, hora_referencia`;
  for (const [nome, q] of [['celulas_rede', qCelulas], ['totais_por_tenant', qTot], ['pico_hora_por_tenant', qHora]] as const) {
    const rows = await db.query(q);
    const texto = rows.map((r: any) => Object.values(r)[0]).join('\n');
    explains[nome] = texto;
    console.log(`\n-- ${nome} --\n${texto.split('\n').slice(0, 6).join('\n')}\n  (...)`);
  }

  console.log('\n═══ BENCHMARK — Modo 1/2/3 ═══');
  const alvos = (await db.query(`SELECT id FROM tenants WHERE name LIKE 'GESC-%' LIMIT 3`)).map((r: any) => r.id);
  const jan = `dataInicial=${mn}T00:00:00.000Z&dataFinal=${mx}T23:59:59.999Z`;
  const m1 = await medir('Modo 1 Rede Completa', `/heatmap?${jan}`, token);
  const m2 = await medir('Modo 2 Franquia', `/heatmap?tenantId=${alvos[0]}&${jan}`, token);
  const m3 = await medir('Modo 3 Comparativo', `/heatmap/comparativo?tenantIds=${alvos.join(',')}&${jan}`, token);

  const ok = (r: any) => r.p95 < 500 && r.p99 < 1000 && CONCS.every((c) => r.porConc[c].p95 < 500 && r.porConc[c].erros === 0);
  const veredito = { modo1: ok(m1), modo2: ok(m2), modo3: ok(m3) };
  console.log(`\nVEREDITO: M1 ${veredito.modo1 ? '✅' : '❌'}  M2 ${veredito.modo2 ? '✅' : '❌'}  M3 ${veredito.modo3 ? '✅' : '❌'}`);

  const [{ gesc_tenants, gesc_corridas }] = await db.query(
    `SELECT (SELECT count(*)::int FROM tenants WHERE name LIKE 'GESC-%') gesc_tenants,
            (SELECT count(*)::int FROM corridas c JOIN tenants t ON t.id=c.tenant_id WHERE t.name LIKE 'GESC-%') gesc_corridas`,
  );

  fs.writeFileSync(OUT, JSON.stringify({
    quando: new Date().toISOString(),
    janela: { de: mn, ate: mx },
    gesc: { tenants: gesc_tenants, corridas: gesc_corridas },
    backfillSegundos: Math.round(bfSecs),
    networkSnapshots: netCounts,
    reconciliacaoRede: { dia: diaFechado, snapshot: Number(snap[0].c), vivo: Number(live[0].c), ok: reconciliacaoOk },
    explainAnalyze: explains,
    modo1: m1, modo2: m2, modo3: m3, veredito,
  }, null, 2));
  console.log(`\nSalvo em ${OUT}`);

  await qr.release();
  await AppDataSource.destroy();
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
