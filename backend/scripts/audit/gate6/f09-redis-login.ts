/* eslint-disable no-console */
/**
 * GATE 6 (F-09) — prova de que um Redis CONGELADO não trava mais o login.
 * No Gate 5, `docker pause techdriver_redis` fazia POST /auth/login pendurar
 * 10s+ (HTTP 000). Com commandTimeout + Promise.race no login-throttle, o
 * login cai no fallback em memória em < 2s.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate6/f09-redis-login.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import { execSync } from 'child_process';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const PW = 'F09pass!2026';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function timedLogin(email: string): Promise<{ ms: number; status: number; ok: boolean }> {
  const t0 = Date.now();
  try {
    const r = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PW }), signal: AbortSignal.timeout(20000),
    });
    const j: any = await r.json().catch(() => ({}));
    return { ms: Date.now() - t0, status: r.status, ok: !!(j?.data?.access_token || j?.data?.accessToken) };
  } catch (e) {
    return { ms: Date.now() - t0, status: 0, ok: false };
  }
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const T = randomUUID(); const uid = randomUUID();
  const email = `f09-${T.slice(0, 8)}@x.test`;
  const results: Record<string, boolean> = {};

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,'F09',$2,$3,'ATIVO',now(),now())`,
      [T, `f09-${T.slice(0, 8)}`, email]);
    const hash = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'F09',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, T, email, hash]);

    const base = await timedLogin(email);
    console.log(`baseline login: ${base.ms}ms · HTTP ${base.status} · token=${base.ok}`);
    results['baseline: login normal funciona'] = base.ok;

    console.log('\n── docker pause techdriver_redis ──');
    execSync('docker pause techdriver_redis', { stdio: 'ignore' });
    await sleep(1500);
    try {
      const frozen1 = await timedLogin(email);
      const frozen2 = await timedLogin(`naoexiste-${T.slice(0, 6)}@x.test`); // 401 rápido
      console.log(`login (redis congelado, user válido):   ${frozen1.ms}ms · HTTP ${frozen1.status} · token=${frozen1.ok}`);
      console.log(`login (redis congelado, user inválido): ${frozen2.ms}ms · HTTP ${frozen2.status}`);
      results['F-09: login com Redis congelado responde em < 3s (era 10s+ no Gate 5)'] = frozen1.ms < 3000 && frozen2.ms < 3000;
      results['F-09: login com Redis congelado AINDA autentica (fallback em memória)'] = frozen1.ok;
      results['F-09: login inválido com Redis congelado ainda rejeita (não trava, não passa)'] = frozen2.status === 401;
    } finally {
      execSync('docker unpause techdriver_redis', { stdio: 'ignore' });
    }
    await sleep(2000);
    const recovered = await timedLogin(email);
    console.log(`\nlogin após unpause: ${recovered.ms}ms · token=${recovered.ok}`);
    results['F-09: login volta ao normal após o Redis voltar'] = recovered.ok && recovered.ms < 3000;

    console.log(`\n${'═'.repeat(70)}\n  GATE 6 · F-09\n${'═'.repeat(70)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(70));
    console.log(`  ${all ? '🟢 F-09 — REDIS CONGELADO NÃO TRAVA MAIS O LOGIN' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await db.query(`DELETE FROM users WHERE id=$1`, [uid]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    try { execSync('docker unpause techdriver_redis', { stdio: 'ignore' }); } catch { /* já rodando */ }
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
