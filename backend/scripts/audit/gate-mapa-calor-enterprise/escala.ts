/* eslint-disable no-console */
/**
 * TECHDRIVER — Mapa de Calor Enterprise: teste de carga.
 *
 * Seeda um tenant GIGANTE (bulk via generate_series) + uma REDE de N tenants,
 * materializa os snapshots (engine.backfill via POST /heatmap/rebuild), e mede
 * P50/P95/P99 de:
 *    - MODO 2  GET /heatmap?tenantId=GIGANTE           (franquia)
 *    - MODO 1  GET /heatmap                            (rede toda, MASTER)
 *    - MODO 3  GET /heatmap/comparativo?tenantIds=...  (Matriz)
 * serial (N=20) e sob concorrência (10 e 20 em paralelo).
 *
 * Também mede o MESMO endpoint forçado ao caminho AO VIVO (status=SOLICITADA,
 * sem coluna materializada) — o "antes" da arquitetura de snapshots.
 *
 * Env:
 *   GIGANTE_CORRIDAS=1000000   REDE_TENANTS=200   REDE_CORRIDAS_CADA=3000
 *   DIAS=180   API=http://localhost:3001/api/v1
 *   SKIP_SEED=1  (reusa o que já está no banco, só mede)
 *
 * Rodar (a partir de backend/):
 *   GIGANTE_CORRIDAS=1000000 REDE_TENANTS=200 npx ts-node -r tsconfig-paths/register \
 *     scripts/audit/gate-mapa-calor-enterprise/escala.ts
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, login, seedUser, seedTenant, percentil } from './_lib';

const PW = 'GmceEscala!2026';
const GIGANTE_CORRIDAS = Number(process.env.GIGANTE_CORRIDAS || 1_000_000);
const REDE_TENANTS = Number(process.env.REDE_TENANTS || 200);
const REDE_CORRIDAS_CADA = Number(process.env.REDE_CORRIDAS_CADA || 3000);
const DIAS = Number(process.env.DIAS || 180);
const SKIP_SEED = process.env.SKIP_SEED === '1';
const CREDS = path.join(__dirname, 'escala-creds.json');
const N = 20;

async function bulkCorridas(db: any, tenantId: string, pax: string[], mot: string[], total: number, latB: number, lngB: number) {
  const LOTE = 50_000;
  for (let feito = 0; feito < total; feito += LOTE) {
    const n = Math.min(LOTE, total - feito);
    await db.query(
      `INSERT INTO corridas (id, tenant_id, passageiro_id, motorista_id, status,
                             origem_endereco, origem_lat, origem_lng, destino_endereco, valor_total, created_at, updated_at)
       SELECT uuid_generate_v4(), $1::uuid,
              ($2::uuid[])[1 + (g % array_length($2::uuid[],1))],
              ($3::uuid[])[1 + (g % array_length($3::uuid[],1))],
              (ARRAY['FINALIZADA','FINALIZADA','FINALIZADA','CANCELADA','EM_ANDAMENTO','SOLICITADA'])[1 + (g % 6)]::corridas_status_enum,
              'Origem carga',
              $4 + ((g % 25) * 0.01) + (random()*0.008),
              $5 + ((g % 25) * 0.01) + (random()*0.008),
              'Destino carga',
              CASE WHEN g % 6 < 3 THEN 15 + (g % 40) ELSE NULL END,
              now() - ((g % $6::int) || ' days')::interval - ((g % 24) || ' hours')::interval,
              now()
       FROM generate_series(1, $7::int) g`,
      [tenantId, pax, mot, latB, lngB, DIAS, n],
    );
    process.stdout.write(`\r   ${tenantId.slice(0, 8)} +${feito + n}/${total}   `);
  }
  process.stdout.write('\n');
}

async function seedActors(db: any, tenantId: string, n: number, tbl: 'passageiros' | 'motoristas'): Promise<string[]> {
  const rows = await db.query(
    tbl === 'passageiros'
      ? `INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
         SELECT uuid_generate_v4(), $1::uuid, 'Pax '||g, 'pax-'||($1::text)||'-'||g||'@x.test', 'ATIVO', now(), now()
         FROM generate_series(1,$2::int) g RETURNING id`
      : `INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
         SELECT uuid_generate_v4(), $1::uuid, 'Mot '||g, 'mot-'||($1::text)||'-'||g||'@x.test', 'ATIVO', 4.7, now(), now()
         FROM generate_series(1,$2::int) g RETURNING id`,
    [tenantId, n],
  );
  return rows.map((r: any) => r.id);
}

async function medir(label: string, pathQ: string, token: string): Promise<{ p50: number; p95: number; p99: number; erros: number; concP95: Record<number, number> }> {
  const serial: number[] = [];
  let erros = 0;
  await new Promise((res) => setTimeout(res, 20_000)); // reseta a janela de rate-limit (240/min) entre labels
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    const r = await get(pathQ, token);
    serial.push(performance.now() - t0);
    if (r.status !== 200) erros++;
  }
  serial.sort((a, b) => a - b);
  const concP95: Record<number, number> = {};
  for (const c of [10, 20]) {
    const all: number[] = [];
    for (let round = 0; round < 2; round++) {
      const batch = await Promise.all(Array.from({ length: c }, async () => {
        const t0 = performance.now();
        const r = await get(pathQ, token);
        if (r.status !== 200) erros++;
        return performance.now() - t0;
      }));
      all.push(...batch);
    }
    all.sort((a, b) => a - b);
    concP95[c] = percentil(all, 95);
  }
  const row = { p50: percentil(serial, 50), p95: percentil(serial, 95), p99: percentil(serial, 99), erros, concP95 };
  console.log(`  ${label.padEnd(34)} p50=${row.p50.toFixed(0).padStart(5)}ms  p95=${row.p95.toFixed(0).padStart(5)}ms  p99=${row.p99.toFixed(0).padStart(5)}ms  conc10-p95=${concP95[10].toFixed(0)}ms  conc20-p95=${concP95[20].toFixed(0)}ms  erros=${erros}`);
  return row;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  let creds: any = fs.existsSync(CREDS) ? JSON.parse(fs.readFileSync(CREDS, 'utf-8')) : null;

  if (!SKIP_SEED || !creds) {
    const run = randomUUID().slice(0, 8);
    const masterEmail = `gmce-esc-master-${run}@x.test`;
    const gigante = randomUUID();
    console.log(`\n== SEED == GIGANTE=${GIGANTE_CORRIDAS}  REDE=${REDE_TENANTS}×${REDE_CORRIDAS_CADA}  DIAS=${DIAS}`);
    await seedUser(db, randomUUID(), masterEmail, 'MASTER_ADMIN', null, PW);

    await seedTenant(db, gigante, `GMCE-GIGANTE-${run}`);
    const gPax = await seedActors(db, gigante, 400, 'passageiros');
    const gMot = await seedActors(db, gigante, 250, 'motoristas');
    console.log(` GIGANTE ${gigante}`);
    await bulkCorridas(db, gigante, gPax, gMot, GIGANTE_CORRIDAS, -23.55, -46.63);

    const redeIds: string[] = [];
    for (let i = 0; i < REDE_TENANTS; i++) {
      const tid = randomUUID();
      redeIds.push(tid);
      await seedTenant(db, tid, `GMCE-REDE-${run}-${i}`);
      const p = await seedActors(db, tid, 20, 'passageiros');
      const m = await seedActors(db, tid, 12, 'motoristas');
      await bulkCorridas(db, tid, p, m, REDE_CORRIDAS_CADA, -23.0 - (i % 10) * 0.5, -46.0 - (i % 10) * 0.5);
      if (i % 25 === 0) process.stdout.write(`\r   rede ${i}/${REDE_TENANTS}   `);
    }
    console.log('\n SEED concluído.');
    creds = { masterEmail, gigante, redeIds, giganteCorridas: GIGANTE_CORRIDAS, redeTenants: REDE_TENANTS };
    fs.writeFileSync(CREDS, JSON.stringify(creds, null, 2));
  }

  const token = await login(creds.masterEmail, PW, {
    get: () => creds.mfaSecret,
    set: (s: string) => { creds.mfaSecret = s; fs.writeFileSync(CREDS, JSON.stringify(creds, null, 2)); },
  });

  // materializa snapshots
  console.log('\n== BACKFILL (engine) ==');
  const base = await db.query(`SELECT COALESCE(ultimo_backfill, to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1`);
  const baselineBackfill = new Date(base[0].b).getTime();
  const tb0 = performance.now();
  const enq = await post('/heatmap/rebuild', token, {});
  console.log(` rebuild enfileirado: ${JSON.stringify(enq.body?.data ?? enq.body)}`);
  let backfillOk = false;
  for (let i = 0; i < 1200; i++) {
    const r = await db.query(`SELECT ultimo_backfill, (SELECT count(*) FROM heatmap_snapshots) n FROM heatmap_snapshot_meta WHERE id=1`);
    const cur = r?.[0]?.ultimo_backfill ? new Date(r[0].ultimo_backfill).getTime() : 0;
    if (cur > baselineBackfill) {
      console.log(` backfill OK em ${((performance.now() - tb0) / 1000).toFixed(0)}s — ${r[0].n} linhas de snapshot`);
      backfillOk = true;
      break;
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
  if (!backfillOk) console.log(' ⚠ backfill não confirmou no tempo limite — medindo mesmo assim (caminho misto/live cobre)');
  // aquece o cache e deixa a janela de rate-limit resetar
  await new Promise((res) => setTimeout(res, 3000));

  const totalCorridas = await db.query(`SELECT count(*)::bigint n FROM corridas`);
  const totalTenants = await db.query(`SELECT count(*)::int n FROM tenants`);
  console.log(`\n== MEDIÇÃO ==  (banco: ${totalCorridas[0].n} corridas, ${totalTenants[0].n} tenants)`);

  const hoje = new Date().toISOString().slice(0, 10);
  const d30 = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const janela = `dataInicial=${d30}T00:00:00.000Z&dataFinal=${hoje}T23:59:59.999Z`;
  const cmpIds = [creds.gigante, ...creds.redeIds.slice(0, 2)].join(',');

  console.log('\n-- SNAPSHOT (arquitetura nova) --');
  const r1 = await medir('MODO 2 franquia GIGANTE (30d)', `/heatmap?tenantId=${creds.gigante}&${janela}`, token);
  const r2 = await medir('MODO 1 rede toda (30d)', `/heatmap?${janela}`, token);
  const r3 = await medir('MODO 3 comparativo 3 franquias', `/heatmap/comparativo?tenantIds=${cmpIds}&${janela}`, token);

  console.log('\n-- AO VIVO forçado (status=SOLICITADA, sem coluna materializada = "o antes") --');
  const l1 = await medir('MODO 2 franquia GIGANTE AO VIVO', `/heatmap?tenantId=${creds.gigante}&status=SOLICITADA&${janela}`, token);
  const l2 = await medir('MODO 1 rede toda AO VIVO', `/heatmap?status=SOLICITADA&${janela}`, token);

  const meta500 = (r: any) => r.p95 < 500 && r.concP95[20] < 500;
  console.log('\n== VEREDITO P95 < 500ms ==');
  console.log(` MODO 1 (rede):        ${meta500(r2) ? '✅' : '❌'}  serial-p95=${r2.p95.toFixed(0)}ms conc20-p95=${r2.concP95[20].toFixed(0)}ms`);
  console.log(` MODO 2 (franquia):    ${meta500(r1) ? '✅' : '❌'}  serial-p95=${r1.p95.toFixed(0)}ms conc20-p95=${r1.concP95[20].toFixed(0)}ms`);
  console.log(` MODO 3 (comparativo): ${meta500(r3) ? '✅' : '❌'}  serial-p95=${r3.p95.toFixed(0)}ms conc20-p95=${r3.concP95[20].toFixed(0)}ms`);
  console.log(`\n ganho vs. ao vivo — franquia: ${(l1.p95 / Math.max(r1.p95, 1)).toFixed(1)}x   rede: ${(l2.p95 / Math.max(r2.p95, 1)).toFixed(1)}x`);

  fs.writeFileSync(path.join(__dirname, 'escala-resultado.json'), JSON.stringify({
    quando: new Date().toISOString(),
    banco: { corridas: String(totalCorridas[0].n), tenants: totalTenants[0].n },
    snapshot: { modo1: r2, modo2: r1, modo3: r3 }, aoVivo: { modo1: l2, modo2: l1 },
    veredito: { modo1: meta500(r2), modo2: meta500(r1), modo3: meta500(r3) },
  }, null, 2));
  console.log('\n resultado salvo em escala-resultado.json');

  await AppDataSource.destroy();
}

main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
