/* eslint-disable no-console */
/**
 * TECHDRIVER — Mapa de Calor Enterprise: medição SEM seed, contra o que já
 * está no banco. Dispara o backfill completo (cronometrado) e mede os 3 modos.
 *
 *   ADMIN_EMAIL=admin@techdriver.com.br ADMIN_PW=... \
 *   TENANT_GIGANTE=<uuid> CMP="<uuid>,<uuid>,<uuid>" \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/medir-atual.ts
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, post, login, percentil } from './_lib';

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@techdriver.com.br';
const ADMIN_PW = process.env.ADMIN_PW || 'dev-Only-Change-Me-8925';
const N = 20;
const MFA_CACHE = path.join(__dirname, 'medir-atual-mfa.json');

async function medir(label: string, q: string, token: string) {
  await new Promise((r) => setTimeout(r, 18_000)); // reseta rate-limit
  const serial: number[] = [];
  let erros = 0;
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    const r = await get(q, token);
    serial.push(performance.now() - t0);
    if (r.status !== 200) erros++;
  }
  serial.sort((a, b) => a - b);
  const conc: Record<number, number> = {};
  for (const c of [10, 20]) {
    const all: number[] = [];
    for (let round = 0; round < 2; round++) {
      const batch = await Promise.all(Array.from({ length: c }, async () => {
        const t0 = performance.now();
        const r = await get(q, token);
        if (r.status !== 200) erros++;
        return performance.now() - t0;
      }));
      all.push(...batch);
    }
    all.sort((a, b) => a - b);
    conc[c] = percentil(all, 95);
  }
  const row = { label, p50: percentil(serial, 50), p95: percentil(serial, 95), p99: percentil(serial, 99), c10: conc[10], c20: conc[20], erros };
  console.log(`  ${label.padEnd(32)} p50=${row.p50.toFixed(0).padStart(5)}  p95=${row.p95.toFixed(0).padStart(5)}  p99=${row.p99.toFixed(0).padStart(6)}  conc10=${row.c10.toFixed(0)}  conc20=${row.c20.toFixed(0)}  erros=${erros}`);
  return row;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;

  const big = await db.query(
    `SELECT tenant_id, count(*)::int n FROM corridas WHERE origem_lat IS NOT NULL GROUP BY tenant_id ORDER BY n DESC LIMIT 4`,
  );
  const gigante = process.env.TENANT_GIGANTE || big[0].tenant_id;
  const cmp = process.env.CMP || big.slice(0, 3).map((r: any) => r.tenant_id).join(',');
  const totalC = (await db.query(`SELECT count(*)::bigint n FROM corridas`))[0].n;
  const totalT = (await db.query(`SELECT count(*)::int n FROM tenants`))[0].n;
  console.log(`\n== BANCO ==  ${totalC} corridas · ${totalT} tenants · GIGANTE ${gigante} = ${big[0].n} corridas georreferenciadas`);

  const mfa = fs.existsSync(MFA_CACHE) ? JSON.parse(fs.readFileSync(MFA_CACHE, 'utf-8')) : {};
  const token = await login(ADMIN_EMAIL, ADMIN_PW, {
    get: () => mfa.secret,
    set: (s: string) => { mfa.secret = s; fs.writeFileSync(MFA_CACHE, JSON.stringify(mfa)); },
  });

  console.log('\n== BACKFILL COMPLETO (engine, cronometrado) ==');
  const baseB = (await db.query(`SELECT COALESCE(ultimo_backfill, to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1`))[0].b;
  const t0 = performance.now();
  console.log(' enfileirando…', JSON.stringify((await post('/heatmap/rebuild', token, {})).body?.data));
  let secs = 0;
  for (let i = 0; i < 1800; i++) {
    const r = await db.query(`SELECT ultimo_backfill b, (SELECT count(*) FROM heatmap_snapshots)::int n FROM heatmap_snapshot_meta WHERE id=1`);
    if (r?.[0]?.b && new Date(r[0].b).getTime() > new Date(baseB).getTime()) {
      secs = (performance.now() - t0) / 1000;
      console.log(` backfill completo em ${secs.toFixed(0)}s — ${r[0].n} linhas de snapshot`);
      break;
    }
    await new Promise((res) => setTimeout(res, 2000));
  }
  const recon = await db.query(`SELECT ultima_reconciliacao_ok ok FROM heatmap_snapshot_meta WHERE id=1`);
  console.log(` reconciliação forense: ${recon[0].ok === true ? 'OK (0 divergência)' : recon[0].ok}`);

  const hoje = new Date().toISOString().slice(0, 10);
  const d30 = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const jan = `dataInicial=${d30}T00:00:00.000Z&dataFinal=${hoje}T23:59:59.999Z`;

  console.log('\n== MEDIÇÃO (P95 alvo < 500ms) ==');
  const r1 = await medir('MODO 1 · Rede Completa', `/heatmap?${jan}`, token);
  const r2 = await medir(`MODO 2 · Franquia (${big[0].n})`, `/heatmap?tenantId=${gigante}&${jan}`, token);
  const r3 = await medir('MODO 3 · Comparativo (3)', `/heatmap/comparativo?tenantIds=${cmp}&${jan}`, token);

  const ok = (r: any) => r.p95 < 500 && r.c20 < 500;
  console.log('\n== VEREDITO ==');
  console.log(` MODO 1: ${ok(r1) ? '✅' : '❌'}   MODO 2: ${ok(r2) ? '✅' : '❌'}   MODO 3: ${ok(r3) ? '✅' : '❌'}`);

  fs.writeFileSync(path.join(__dirname, 'medir-atual-resultado.json'), JSON.stringify({
    quando: new Date().toISOString(),
    banco: { corridas: String(totalC), tenants: totalT, giganteCorridas: big[0].n },
    backfillSegundos: Math.round(secs),
    modo1: r1, modo2: r2, modo3: r3,
    veredito: { modo1: ok(r1), modo2: ok(r2), modo3: ok(r3) },
  }, null, 2));
  console.log('\n salvo em medir-atual-resultado.json');
  await AppDataSource.destroy();
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
