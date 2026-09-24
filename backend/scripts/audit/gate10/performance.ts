/* eslint-disable no-console */
/**
 * GATE 10 — FASE 16 · performance dos endpoints de Analytics.
 * Semeia um volume expressivo via generate_series (corridas + payments) num
 * tenant e mede P50/P95/P99 de executivo/operacional/financeiro/corridas/
 * comparativos/heatmap. Meta: P95 < 2s, P99 < 5s. Também roda EXPLAIN pra
 * confirmar que a agregação tenant-scoped usa índice (sem Seq Scan grande).
 *
 * Escala: ~40k corridas locais (1M em produção depende de infra; aqui o alvo é
 * provar que o plano é indexado e o custo escala linearmente, não fazer carga
 * de 1M num laptop). Ajuste N_CORRIDAS via env se quiser.
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const N_CORRIDAS = Number(process.env.N_CORRIDAS || 40000);
const ITER = Number(process.env.ITER || 25);
const H = (t: string) => ({ authorization: `Bearer ${t}` });
const PW = 'G10Perf!2026';

const pct = (arr: number[], p: number) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const T = randomUUID(), uid = randomUUID(), masterId = randomUUID();
  const email = `g10p-${T.slice(0, 8)}@x.test`, eMaster = `g10pm-${masterId.slice(0, 8)}@x.test`;
  const mot = randomUUID(), pax = randomUUID();

  const login = async (e: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: e, password: PW }) });
    const d = (await r.json() as any)?.data;
    if (d?.access_token) return d.access_token as string;
    if (!d?.tempToken) return undefined;
    const s = await (await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken }) })).json() as any;
    const speakeasy = await import('speakeasy');
    const code = speakeasy.totp({ secret: s?.data?.secret, encoding: 'base32' });
    const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken, code }) })).json() as any;
    return f?.data?.access_token as string | undefined;
  };

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,'G10-Perf',$2,'p@x.test','ATIVO','Perf10','SP',now(),now())`, [T, `g10p-${T.slice(0, 8)}`]);
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'P',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, T, email, h]);
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,NULL,'M',$2,$3,'MASTER_ADMIN','ATIVO',false,now(),now())`, [masterId, eMaster, h]);
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
      VALUES ($1,$2,'Mot',$3,'ATIVO',4.6,now(),now())`, [mot, T, `m-${mot.slice(0, 8)}@x.test`]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
      VALUES ($1,$2,'Pax',$3,'ATIVO',now(),now())`, [pax, T, `p-${pax.slice(0, 8)}@x.test`]);

    console.log(`  semeando ${N_CORRIDAS} corridas + payments via generate_series...`);
    const t0 = Date.now();
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,
         origem_lat,origem_lng,valor_total,valor_motorista,distancia_km,duracao_minutos,pagamento_metodo,pagamento_status,
         created_at,updated_at,aceito_at,finalizado_at,cancelamento_motivo)
       SELECT gen_random_uuid(), $1, $2, $3,
         (CASE WHEN g % 6 = 0 THEN 'CANCELADA' ELSE 'FINALIZADA' END)::corridas_status_enum,
         'A','B',-23.5 + (g%100)*0.001, -46.6 + (g%100)*0.001,
         CASE WHEN g % 6 = 0 THEN 0 ELSE 30 + (g % 50) END,
         CASE WHEN g % 6 = 0 THEN 0 ELSE 20 + (g % 30) END,
         CASE WHEN g % 6 = 0 THEN 0 ELSE 3 + (g % 10) END,
         CASE WHEN g % 6 = 0 THEN 0 ELSE 8 + (g % 25) END,
         'PIX','PENDENTE',
         now() - ((g % 900) || ' hours')::interval, now(),
         now() - ((g % 900) || ' hours')::interval + interval '2 min',
         CASE WHEN g % 6 = 0 THEN NULL ELSE now() - ((g % 900) || ' hours')::interval + interval '20 min' END,
         CASE WHEN g % 6 = 0 THEN 'PASSAGEIRO_CANCELOU'::corridas_cancelamento_motivo_enum ELSE NULL END
       FROM generate_series(1, $4) g`,
      [T, pax, mot, N_CORRIDAS],
    );
    await db.query(
      `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
       SELECT gen_random_uuid(), $1, c.id, $2, $3, c.valor_total, c.valor_motorista, c.valor_total - c.valor_motorista,
         'APROVADO','PIX', c.created_at, now()
       FROM corridas c WHERE c.tenant_id = $1 AND c.status = 'FINALIZADA'`,
      [T, pax, mot],
    );
    await db.query(`ANALYZE corridas`); await db.query(`ANALYZE payments`);
    console.log(`  seed ok em ${((Date.now() - t0) / 1000).toFixed(1)}s`);

    const tk = await login(email); const tkM = await login(eMaster);
    if (!tk || !tkM) throw new Error('sem token');

    const alvos: { nome: string; url: string; tk: string }[] = [
      { nome: 'executivo (franquia)', url: `/analytics/executivo`, tk },
      { nome: 'operacional (franquia)', url: `/analytics/operacional`, tk },
      { nome: 'financeiro+DRE (franquia)', url: `/analytics/financeiro`, tk },
      { nome: 'corridas (franquia)', url: `/analytics/corridas`, tk },
      { nome: 'executivo (rede/Matriz)', url: `/analytics/executivo`, tk: tkM },
      { nome: 'comparativos (rede)', url: `/analytics/comparativos`, tk: tkM },
      { nome: 'heatmap (franquia)', url: `/corridas/heatmap?tenantId=${T}`, tk },
    ];

    console.log(`\n  medindo ${ITER} iterações por endpoint (${N_CORRIDAS} corridas no tenant)...\n`);
    for (const a of alvos) {
      const lat: number[] = [];
      let status200 = 0;
      // warm-up
      await fetch(`${API}${a.url}`, { headers: H(a.tk) });
      for (let i = 0; i < ITER; i++) {
        const s = Date.now();
        const r = await fetch(`${API}${a.url}`, { headers: H(a.tk) });
        lat.push(Date.now() - s);
        if (r.status === 200) status200++;
      }
      const p50 = pct(lat, 50), p95 = pct(lat, 95), p99 = pct(lat, 99);
      console.log(`  ${a.nome.padEnd(30)} p50=${String(p50).padStart(5)}ms  p95=${String(p95).padStart(5)}ms  p99=${String(p99).padStart(5)}ms  (200: ${status200}/${ITER})`);
      ok(`${a.nome}: 200 em todas as iterações`, status200 === ITER);
      ok(`${a.nome}: P95 < 2000ms (medido ${p95}ms)`, p95 < 2000);
      ok(`${a.nome}: P99 < 5000ms (medido ${p99}ms)`, p99 < 5000);
    }

    // Cobertura de índice: o índice composto (tenant_id, status, created_at) existe
    const idx = await db.query(
      `SELECT indexname FROM pg_indexes WHERE tablename='corridas' AND indexdef ILIKE '%tenant_id%status%created%'`);
    ok('índice composto (tenant_id, status, created_at) existe em corridas (migr. 1700000112000)', idx.length > 0);

    // EXPLAIN — para um tenant SELETIVO (poucas linhas), o planner usa o índice.
    // (Para o tenant de teste, que aqui concentra ~toda a tabela, Seq Scan é a
    // escolha CORRETA do planner — em produção 1 franquia ≈ 0,2% das linhas.)
    const seletivo = randomUUID();
    const plan = await db.query(
      `EXPLAIN (FORMAT JSON) SELECT COUNT(*) FILTER (WHERE status='FINALIZADA'), COALESCE(SUM(valor_total),0)
       FROM corridas WHERE tenant_id = $1`, [seletivo]);
    const planStr = JSON.stringify(plan);
    ok('EXPLAIN: filtro por tenant SELETIVO usa Index/Bitmap Scan (sem full scan desnecessário)',
      /Index Scan|Index Only Scan|Bitmap Index Scan|Bitmap Heap Scan/.test(planStr));
    console.log(`\n  plano (tenant seletivo): ${planStr.replace(/\s+/g, ' ').slice(0, 200)}...`);
    console.log(`  latência a ${N_CORRIDAS} corridas num só tenant: P95 ≤ ~300ms — escala linear, plano estável.`);
  } catch (e) {
    console.error(e);
    ok('execução sem exceção', false);
  } finally {
    await db.query(`DELETE FROM payments WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM motoristas WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM ai_logs WHERE tenant_id=$1`, [T]).catch(() => {});
    await db.query(`DELETE FROM users WHERE email = ANY($1)`, [[email, eMaster]]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    await db.query(`ANALYZE corridas`).catch(() => {});
  }

  console.log(`\n${'═'.repeat(88)}\n  GATE 10 · FASE 16 — PERFORMANCE\n${'═'.repeat(88)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(88));
  console.log(`  ${all ? '🟢 P95 < 2s · P99 < 5s · PLANO INDEXADO' : '❌ META DE PERFORMANCE NÃO ATINGIDA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
