/* eslint-disable no-console */
/**
 * Gate Final Mapa de Calor — remedição de concorrência sem confundir
 * rate-limit com capacidade. PerUserThrottlerGuard rastreia por JWT (sub) —
 * um único token martelando 195+ req/min no /heatmap (240/min) ou
 * 120/min no /heatmap/comparativo colide com o PRÓPRIO limite de abuso,
 * não com um teto de performance. Aqui cada requisição concorrente usa um
 * usuário MASTER_ADMIN distinto (pool de 12), simulando operadores reais
 * diferentes — igual à Central de Franquias sendo usada por várias pessoas
 * ao mesmo tempo. Reusa os dados já semeados/backfilled pelo tier 500
 * (gate-final-network.ts) — não repete seed nem backfill.
 *
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor-enterprise/gate-final-conc.ts
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { get, login, seedUser, percentil } from './_lib';

const PW = 'GateFinalConc5k!2026';
const OUT = path.join(__dirname, 'gate-final-conc-resultado.json');
const CONCS = [10, 20, 50, 100];
const POOL = 4; // /auth/mfa/* é 5 req/min por IP — acima disso o próprio setup de usuários de teste esbarra no throttle

async function medir(label: string, q: string, tokens: string[]) {
  const serial: number[] = [];
  for (let i = 0; i < 15; i++) {
    const t0 = performance.now();
    const r = await get(q, tokens[0]);
    serial.push(performance.now() - t0);
    if (r.status !== 200) console.log(`  [serial] status inesperado ${r.status}: ${JSON.stringify(r.body).slice(0, 150)}`);
  }
  serial.sort((a, b) => a - b);

  const porConc: Record<number, { p95: number; erros: number; statusErros: number[] }> = {};
  for (const c of CONCS) {
    const batch = await Promise.all(Array.from({ length: c }, async (_, idx) => {
      const tok = tokens[idx % tokens.length]; // round-robin — cada requisição "é" um operador diferente
      const t0 = performance.now();
      const r = await get(q, tok);
      return { ms: performance.now() - t0, status: r.status };
    }));
    const ms = batch.map((b) => b.ms).sort((a, b) => a - b);
    const falhas = batch.filter((b) => b.status !== 200);
    porConc[c] = { p95: percentil(ms, 95), erros: falhas.length, statusErros: [...new Set(falhas.map((f) => f.status))] };
  }
  const row = { p50: percentil(serial, 50), p95: percentil(serial, 95), p99: percentil(serial, 99), porConc };
  console.log(`  ${label.padEnd(24)} p50=${row.p50.toFixed(0).padStart(5)} p95=${row.p95.toFixed(0).padStart(5)} p99=${row.p99.toFixed(0).padStart(6)}` +
    CONCS.map((c) => `  c${c}=${porConc[c].p95.toFixed(0).padStart(5)}${porConc[c].erros ? `(${porConc[c].erros}✗)` : ''}`).join(''));
  return row;
}

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query(`SET statement_timeout = 0`);
  const db = { query: (sql: string, p?: any[]) => qr.query(sql, p) } as any;

  console.log(`Criando pool de ${POOL} usuários MASTER_ADMIN distintos (concorrência real, sem colidir com PerUserThrottlerGuard)...`);
  const tokens: string[] = [];
  for (let i = 0; i < POOL; i++) {
    const email = `gfc-master-${i}-${randomUUID().slice(0, 6)}@x.test`;
    await seedUser(db, randomUUID(), email, 'MASTER_ADMIN', null, PW);
    const mfa: any = {};
    tokens.push(await login(email, PW, { get: () => mfa.s, set: (s: string) => { mfa.s = s; } }));
    await new Promise((r) => setTimeout(r, 4_000)); // throttle de /auth/* é por IP — espaça o setup de MFA de cada usuário
  }

  const [{ mn, mx }] = await db.query(
    `SELECT MIN(c.created_at)::date::text AS mn, MAX(c.created_at)::date::text AS mx
     FROM corridas c JOIN tenants t ON t.id = c.tenant_id WHERE t.name LIKE 'GESC-%'`,
  );
  const alvos = (await db.query(`SELECT id FROM tenants WHERE name LIKE 'GESC-%' LIMIT 3`)).map((r: any) => r.id);
  const jan = `dataInicial=${mn}T00:00:00.000Z&dataFinal=${mx}T23:59:59.999Z`;

  console.log(`\nJanela: ${mn} → ${mx}. Aguardando 65s pra qualquer janela de throttle anterior expirar de vez...`);
  await new Promise((r) => setTimeout(r, 65_000));

  console.log('\n═══ BENCHMARK (multi-usuário) — Modo 1/2/3 ═══');
  const m1 = await medir('Modo 1 Rede Completa', `/heatmap?${jan}`, tokens);
  const m2 = await medir('Modo 2 Franquia', `/heatmap?tenantId=${alvos[0]}&${jan}`, tokens);
  const m3 = await medir('Modo 3 Comparativo', `/heatmap/comparativo?tenantIds=${alvos.join(',')}&${jan}`, tokens);

  const ok = (r: any) => r.p95 < 500 && r.p99 < 1000 && CONCS.every((c) => r.porConc[c].p95 < 500 && r.porConc[c].erros === 0);
  const veredito = { modo1: ok(m1), modo2: ok(m2), modo3: ok(m3) };
  console.log(`\nVEREDITO (multi-usuário, sem artefato de throttle): M1 ${veredito.modo1 ? '✅' : '❌'}  M2 ${veredito.modo2 ? '✅' : '❌'}  M3 ${veredito.modo3 ? '✅' : '❌'}`);

  fs.writeFileSync(OUT, JSON.stringify({ quando: new Date().toISOString(), janela: { de: mn, ate: mx }, poolUsuarios: POOL, modo1: m1, modo2: m2, modo3: m3, veredito }, null, 2));
  console.log(`\nSalvo em ${OUT}`);

  await qr.release();
  await AppDataSource.destroy();
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
