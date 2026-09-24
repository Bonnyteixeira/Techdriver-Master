/* eslint-disable no-console */
/**
 * Gate Definitivo — SLA sob "N usuários simultâneos" (régua fixa do prompt).
 *
 * Cenário do prompt = N operadores DISTINTOS fazendo 1 requisição ao mesmo
 * tempo (não 1 operador martelando N vezes — isso mede o PerUserThrottlerGuard,
 * o guard de abuso, não a capacidade). Então:
 *   · seeda N usuários MASTER_ADMIN reais no banco,
 *   · emite 1 JWT válido por usuário DIRETO com o JWT_SECRET real (o
 *     JwtStrategy revalida sub/role/status no banco — nada de mock; só pula o
 *     TOTP, que não é o objeto do teste e cujo rate-limit de setup, 5/min por
 *     IP, impediria criar 100 usuários),
 *   · cada requisição concorrente usa um usuário diferente (round-robin no pool
 *     de N) — cada operador faz ROUNDS requisições no total, folgado abaixo do
 *     teto de 240/min (/heatmap) e 120/min (/heatmap/comparativo).
 *
 * Latência AUTORITATIVA = histograma Prometheus
 * techdriver_heatmap_request_duration_seconds (medido DENTRO do backend, imune
 * à fome de CPU do cliente de carga na mesma bancada de 4 vCPU). Também
 * registra relógio de parede do cliente e distribuição de status HTTP.
 * Infra real: Postgres + Redis + BullMQ + backend + JWT + multi-tenant.
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import * as jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, seedUser } from './_lib';

const OUT = path.join(__dirname, 'gate-definitivo-slo-resultado.json');
const METRICS_TOKEN = process.env.METRICS_TOKEN ?? '' /* do .env — nunca literal (valor antigo vazou e foi rotacionado) */;
const JWT_SECRET = process.env.JWT_SECRET ?? '' /* do backend/.env — nunca literal */;
const ROUNDS = Number(process.env.ROUNDS || 5);
const BUCKETS = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, Infinity];
const H = (t: string) => ({ authorization: `Bearer ${t}` });

interface Hist { count: number; sum: number; le: Record<string, number>; }

async function lerHist(modo: string): Promise<Hist> {
  const txt = await (await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${METRICS_TOKEN}` } })).text();
  const le: Record<string, number> = {};
  let count = 0; let sum = 0;
  for (const line of txt.split('\n')) {
    if (!line.startsWith('techdriver_heatmap_request_duration_seconds')) continue;
    if (!line.includes(`modo="${modo}"`)) continue;
    const val = Number(line.trim().split(/\s+/).pop());
    if (line.includes('_bucket{')) { const m = line.match(/le="([^"]+)"/); if (m) le[m[1]] = (le[m[1]] ?? 0) + val; }
    else if (line.includes('_count{')) count += val;
    else if (line.includes('_sum{')) sum += val;
  }
  return { count, sum, le };
}

function percentilDelta(antes: Hist, depois: Hist, p: number): number {
  const total = depois.count - antes.count;
  if (total <= 0) return 0;
  const alvo = (p / 100) * total;
  let prevCum = 0; let prevLe = 0;
  for (const b of BUCKETS) {
    const key = b === Infinity ? '+Inf' : String(b);
    const cum = (depois.le[key] ?? 0) - (antes.le[key] ?? 0);
    if (cum >= alvo) {
      if (b === Infinity) return prevLe * 1000;
      const frac = (alvo - prevCum) / Math.max(1, cum - prevCum);
      return (prevLe + frac * (b - prevLe)) * 1000;
    }
    prevCum = cum; prevLe = b === Infinity ? prevLe : b;
  }
  return prevLe * 1000;
}

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;

  const N = 100;
  console.log(`Seed de ${N} usuários MASTER_ADMIN reais + emissão de JWT direto (JWT_SECRET real, JwtStrategy revalida no banco)...`);
  const tokens: string[] = [];
  for (let i = 0; i < N; i++) {
    const id = randomUUID();
    const email = `gdslo-${i}-${id.slice(0, 6)}@x.test`;
    await seedUser(db, id, email, 'MASTER_ADMIN', null, 'x');
    tokens.push(jwt.sign({ sub: id, role: 'MASTER_ADMIN', email }, JWT_SECRET, { expiresIn: '30m' }));
  }
  // sanity: 1 token responde 200
  const [{ mn, mx }] = await db.query(
    `SELECT MIN(c.created_at)::date::text mn, MAX(c.created_at)::date::text mx
     FROM corridas c JOIN tenants t ON t.id=c.tenant_id WHERE t.name LIKE 'GESC-%'`);
  const alvos = (await db.query(`SELECT id FROM tenants WHERE name LIKE 'GESC-%' LIMIT 3`)).map((r: any) => r.id);
  const jan = `dataInicial=${mn}T00:00:00.000Z&dataFinal=${mx}T23:59:59.999Z`;
  const sanity = await fetch(`${API}/heatmap?${jan}`, { headers: H(tokens[0]) });
  console.log(`Janela GESC ${mn}→${mx} · sanity /heatmap → ${sanity.status}`);
  if (sanity.status !== 200) { console.error('JWT direto não autenticou — abortando.', await sanity.text()); process.exit(1); }

  const modos = [
    { nome: 'Modo 1 — Rede Completa', modoMetrica: 'rede', url: `/heatmap?${jan}`, concs: [10, 20], regua: [10, 20] },
    { nome: 'Modo 2 — Franquia', modoMetrica: 'franquia', url: `/heatmap?tenantId=${alvos[0]}&${jan}`, concs: [10, 20, 50, 100], regua: [10, 20, 50, 100] },
    { nome: 'Modo 3 — Comparativo', modoMetrica: 'comparativo', url: `/heatmap/comparativo?tenantIds=${alvos.join(',')}&${jan}`, concs: [10, 20, 50, 100], regua: [10, 20, 50, 100] },
  ];

  const resultado: any = { quando: new Date().toISOString(), janela: { de: mn, ate: mx }, usuariosDistintos: N, rounds: ROUNDS, modos: {} };

  for (const m of modos) {
    console.log(`\n═══ ${m.nome}  (métrica server-side modo="${m.modoMetrica}") ═══`);
    resultado.modos[m.modoMetrica] = { nome: m.nome, porConc: {} };
    await fetch(`${API}${m.url}`, { headers: H(tokens[0]) }); // aquece cache
    for (const c of m.concs) {
      const antes = await lerHist(m.modoMetrica);
      const status: Record<number, number> = {};
      const clientMs: number[] = [];
      for (let r = 0; r < ROUNDS; r++) {
        const batch = await Promise.all(Array.from({ length: c }, async (_, idx) => {
          const t0 = performance.now();
          const res = await fetch(`${API}${m.url}`, { headers: H(tokens[idx % tokens.length]) });
          await res.text();
          return { ms: performance.now() - t0, st: res.status };
        }));
        for (const b of batch) { clientMs.push(b.ms); status[b.st] = (status[b.st] ?? 0) + 1; }
        await new Promise((res) => setTimeout(res, 400));
      }
      await new Promise((res) => setTimeout(res, 600));
      const depois = await lerHist(m.modoMetrica);
      const amostras = depois.count - antes.count;
      const media = amostras > 0 ? ((depois.sum - antes.sum) / amostras) * 1000 : 0;
      const p50 = percentilDelta(antes, depois, 50);
      const p95 = percentilDelta(antes, depois, 95);
      const p99 = percentilDelta(antes, depois, 99);
      clientMs.sort((a, b) => a - b);
      const cliP95 = clientMs[Math.ceil(0.95 * clientMs.length) - 1] ?? 0;
      const nao200 = Object.entries(status).filter(([s]) => s !== '200').reduce((a, [, n]) => a + n, 0);
      const err5xx = Object.entries(status).filter(([s]) => Number(s) >= 500).reduce((a, [, n]) => a + n, 0);
      const slaOk = p95 <= 500 && p99 <= 1000 && err5xx === 0 && nao200 === 0;
      resultado.modos[m.modoMetrica].porConc[c] = {
        amostrasServer: amostras, mediaServerMs: +media.toFixed(1),
        p50ServerMs: +p50.toFixed(1), p95ServerMs: +p95.toFixed(1), p99ServerMs: +p99.toFixed(1),
        clienteP95Ms: +cliP95.toFixed(1), status, nao200, err5xx, slaOk,
      };
      console.log(`  c${String(c).padStart(3)}  server p50=${p50.toFixed(0).padStart(4)} p95=${p95.toFixed(0).padStart(4)} p99=${p99.toFixed(0).padStart(5)} média=${media.toFixed(0).padStart(4)}  cliente p95=${cliP95.toFixed(0).padStart(5)}  status=${JSON.stringify(status)}  ${slaOk ? '✅' : '❌'}`);
    }
  }

  const ok = (modo: string, regua: number[]) => regua.every((c) => resultado.modos[modo].porConc[c]?.slaOk);
  resultado.veredito = {
    modo1_rede: ok('rede', [10, 20]),
    modo2_franquia: ok('franquia', [10, 20, 50, 100]),
    modo3_comparativo: ok('comparativo', [10, 20, 50, 100]),
  };
  resultado.aprovado = resultado.veredito.modo1_rede && resultado.veredito.modo2_franquia && resultado.veredito.modo3_comparativo;

  await db.query(`DELETE FROM users WHERE email LIKE 'gdslo-%@x.test'`);
  fs.writeFileSync(OUT, JSON.stringify(resultado, null, 2));
  console.log(`\nVEREDITO (régua fixa) — M1 rede 10/20: ${resultado.veredito.modo1_rede ? '✅' : '❌'} · M2 franquia 10/20/50/100: ${resultado.veredito.modo2_franquia ? '✅' : '❌'} · M3 comparativo 10/20/50/100: ${resultado.veredito.modo3_comparativo ? '✅' : '❌'}`);
  console.log(`${resultado.aprovado ? '✅ SLA APROVADO' : '❌ SLA REPROVADO'}  → ${OUT}`);
  await qr.release();
  await AppDataSource.destroy();
  process.exit(resultado.aprovado ? 0 : 1);
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
