/* eslint-disable no-console */
/**
 * TECHDRIVER — Gate Final: benchmark REAL de rede grande (100 → 5000 franquias).
 * Sem extrapolação. Seed em massa via generate_series + LATERAL, backfill pelo
 * engine, medição dos 3 modos (P50/P95/P99, serial + concorrência).
 *
 *   TIERS="100,500,1000,2500,5000" CORRIDAS_TENANT=250 DIAS=45 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/escala-5000.ts
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, login, seedUser, percentil } from './_lib';

const PW = 'Gesc5k!2026';
const TIERS = (process.env.TIERS || '100,500,1000,2500,5000').split(',').map(Number);
const CORRIDAS_TENANT = Number(process.env.CORRIDAS_TENANT || 250);
const DIAS = Number(process.env.DIAS || 45);
const N = 15;
const OUT = path.join(__dirname, 'escala-5000-resultado.json');

async function seedTier(db: any, prefixo: string, quantidade: number, jaCriados: number): Promise<void> {
  const novos = quantidade - jaCriados;
  if (novos <= 0) return;
  console.log(`  seed: +${novos} tenants (${jaCriados} → ${quantidade})…`);
  // tenants
  // city é único por tenant (idx_tenants_uma_cidade_uma_franquia: 1 FRANQUIA por (city,state)).
  const UFS = ['SP', 'RJ', 'MG', 'BA', 'PR', 'RS', 'SC', 'GO', 'PE', 'CE'];
  await db.query(
    `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
     SELECT uuid_generate_v4(), $1||'-'||g, $1||'-'||g||'-'||floor(random()*1e6), 'FRANQUIA',
            'gesc-'||g||'@x.test', 'ATIVO', $1||'-C-'||g, ($4::text[])[1 + (g % array_length($4::text[],1))], now(), now()
     FROM generate_series($2::int, $3::int) g`,
    [prefixo, jaCriados + 1, quantidade, UFS],
  );
  const ids = (await db.query(`SELECT id FROM tenants WHERE name LIKE $1||'-%'`, [prefixo])).map((r: any) => r.id);
  // 3 pax + 3 mot por tenant
  await db.query(
    `INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
     SELECT uuid_generate_v4(), t.id, 'Pax', 'p-'||t.id||'-'||g||'@x.test', 'ATIVO', now(), now()
     FROM tenants t CROSS JOIN generate_series(1,3) g
     WHERE t.name LIKE $1||'-%' AND NOT EXISTS (SELECT 1 FROM passageiros p WHERE p.tenant_id=t.id)`,
    [prefixo],
  );
  await db.query(
    `INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
     SELECT uuid_generate_v4(), t.id, 'Mot', 'm-'||t.id||'-'||g||'@x.test', 'ATIVO', 4.7, now(), now()
     FROM tenants t CROSS JOIN generate_series(1,3) g
     WHERE t.name LIKE $1||'-%' AND NOT EXISTS (SELECT 1 FROM motoristas m WHERE m.tenant_id=t.id)`,
    [prefixo],
  );
  void ids;
  // corridas — LATERAL pega 1 pax/mot por tenant (não por linha); status/coords espalhados
  const LOTE_TENANTS = 800;
  const alvo = await db.query(`SELECT id, row_number() OVER () rn FROM tenants WHERE name LIKE $1||'-%' ORDER BY id`, [prefixo]);
  for (let i = 0; i < alvo.length; i += LOTE_TENANTS) {
    const lote = alvo.slice(i, i + LOTE_TENANTS).map((r: any) => r.id);
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,valor_total,created_at,updated_at)
       SELECT uuid_generate_v4(), t.id, p.id, m.id,
              (ARRAY['FINALIZADA','FINALIZADA','FINALIZADA','CANCELADA','EM_ANDAMENTO','SOLICITADA'])[1+(g%6)]::corridas_status_enum,
              'o', -23.5 - ((t.rn%40)*0.05) + ((g%20)*0.01), -46.6 - ((t.rn%40)*0.05) + ((g%20)*0.01), 'd',
              CASE WHEN g%6<3 THEN 15+(g%40) ELSE NULL END,
              now() - ((g % $2::int) || ' days')::interval - ((g%24)||' hours')::interval, now()
       FROM (SELECT id, row_number() OVER () rn FROM tenants WHERE id = ANY($3::uuid[])) t
       JOIN LATERAL (SELECT id FROM passageiros WHERE tenant_id=t.id LIMIT 1) p ON true
       JOIN LATERAL (SELECT id FROM motoristas WHERE tenant_id=t.id LIMIT 1) m ON true
       CROSS JOIN generate_series(1, $1::int) g`,
      [CORRIDAS_TENANT, DIAS, lote],
    );
    process.stdout.write(`\r    corridas ${Math.min(i + LOTE_TENANTS, alvo.length)}/${alvo.length} tenants   `);
  }
  process.stdout.write('\n');
}

async function medir(label: string, q: string, token: string) {
  await new Promise((r) => setTimeout(r, 16_000));
  const serial: number[] = [];
  let erros = 0;
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    const r = await get(q, token);
    serial.push(performance.now() - t0);
    if (r.status !== 200) erros++;
  }
  serial.sort((a, b) => a - b);
  const all: number[] = [];
  for (let round = 0; round < 2; round++) {
    const batch = await Promise.all(Array.from({ length: 20 }, async () => {
      const t0 = performance.now();
      const r = await get(q, token);
      if (r.status !== 200) erros++;
      return performance.now() - t0;
    }));
    all.push(...batch);
  }
  all.sort((a, b) => a - b);
  const row = { p50: percentil(serial, 50), p95: percentil(serial, 95), p99: percentil(serial, 99), c20p95: percentil(all, 95), erros };
  console.log(`    ${label.padEnd(26)} p50=${row.p50.toFixed(0).padStart(5)}  p95=${row.p95.toFixed(0).padStart(5)}  p99=${row.p99.toFixed(0).padStart(6)}  conc20-p95=${row.c20p95.toFixed(0).padStart(5)}  erros=${erros}`);
  return row;
}

async function main() {
  await AppDataSource.initialize();
  // Conexão dedicada para o seed em massa — sem teto de tempo por statement.
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query(`SET statement_timeout = 0`);
  const db = { query: (sql: string, p?: any[]) => qr.query(sql, p) } as any;
  const prefixo = 'GESC';
  const masterEmail = `gesc-master-${randomUUID().slice(0, 8)}@x.test`;
  await seedUser(db, randomUUID(), masterEmail, 'MASTER_ADMIN', null, PW);
  const mfa: any = {};
  const token = await login(masterEmail, PW, { get: () => mfa.s, set: (s: string) => { mfa.s = s; } });

  const resultados: any[] = [];
  let jaCriados = Number((await db.query(`SELECT count(*)::int n FROM tenants WHERE name LIKE $1||'-%'`, [prefixo]))[0].n);

  for (const tier of TIERS) {
    console.log(`\n═══ TIER ${tier} FRANQUIAS ═══`);
    await seedTier(db, prefixo, tier, jaCriados);
    jaCriados = tier;

    // backfill (engine, fan-out) — cronometrado
    const baseB = new Date((await db.query(`SELECT COALESCE(ultimo_backfill,to_timestamp(0)) b FROM heatmap_snapshot_meta WHERE id=1`))[0].b).getTime();
    const tb = performance.now();
    await post('/heatmap/rebuild', token, { desde: new Date(Date.now() - (DIAS + 2) * 86400_000).toISOString().slice(0, 10) });
    let bfSecs = 0;
    for (let i = 0; i < 1200; i++) {
      const r = await db.query(`SELECT ultimo_backfill b FROM heatmap_snapshot_meta WHERE id=1`);
      if (r?.[0]?.b && new Date(r[0].b).getTime() > baseB) { bfSecs = (performance.now() - tb) / 1000; break; }
      await new Promise((res) => setTimeout(res, 2000));
    }
    const totC = (await db.query(`SELECT count(*)::bigint n FROM corridas`))[0].n;
    const totT = (await db.query(`SELECT count(*)::int n FROM tenants`))[0].n;
    console.log(`  backfill ${bfSecs.toFixed(0)}s · banco: ${totC} corridas / ${totT} tenants`);

    const hoje = new Date().toISOString().slice(0, 10);
    const d30 = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const jan = `dataInicial=${d30}T00:00:00.000Z&dataFinal=${hoje}T23:59:59.999Z`;
    const alvos = (await db.query(`SELECT id FROM tenants WHERE name LIKE $1||'-%' LIMIT 3`, [prefixo])).map((r: any) => r.id);

    const m1 = await medir('Modo 1 Rede Completa', `/heatmap?${jan}`, token);
    const m2 = await medir('Modo 2 Franquia', `/heatmap?tenantId=${alvos[0]}&${jan}`, token);
    const m3 = await medir('Modo 3 Comparativo', `/heatmap/comparativo?tenantIds=${alvos.join(',')}&${jan}`, token);

    const ok = (r: any) => r.p95 < 500 && r.c20p95 < 500 && r.p99 < 1000;
    const veredito = { modo1: ok(m1), modo2: ok(m2), modo3: ok(m3) };
    console.log(`  VEREDITO: M1 ${veredito.modo1 ? '✅' : '❌'}  M2 ${veredito.modo2 ? '✅' : '❌'}  M3 ${veredito.modo3 ? '✅' : '❌'}`);
    resultados.push({ tier, banco: { corridas: String(totC), tenants: totT }, backfillSegundos: Math.round(bfSecs), modo1: m1, modo2: m2, modo3: m3, veredito });
    fs.writeFileSync(OUT, JSON.stringify({ quando: new Date().toISOString(), corridasPorTenant: CORRIDAS_TENANT, dias: DIAS, tiers: resultados }, null, 2));
  }

  console.log('\n═══ CONSOLIDADO ═══');
  console.log('tier   corridas   M1-p95  M1-c20  M2-p95  M3-p95   veredito');
  for (const r of resultados) {
    const v = r.veredito.modo1 && r.veredito.modo2 && r.veredito.modo3 ? 'PASS' : 'FAIL';
    console.log(`${String(r.tier).padStart(4)}  ${String(r.banco.corridas).padStart(9)}  ${r.modo1.p95.toFixed(0).padStart(6)}  ${r.modo1.c20p95.toFixed(0).padStart(6)}  ${r.modo2.p95.toFixed(0).padStart(6)}  ${r.modo3.p95.toFixed(0).padStart(6)}   ${v}`);
  }
  console.log(`\n salvo em ${OUT}`);
  await qr.release();
  await AppDataSource.destroy();
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
