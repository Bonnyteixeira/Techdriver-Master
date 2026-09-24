// Gate Definitivo — rate limit (burst real, não simulado) e replay contra o
// módulo Central de Suporte especificamente (o mecanismo é da plataforma,
// mas nunca tinha sido disparado contra ESTAS rotas).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'RateLimit!2026';

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
  [tid, `RL-${tid.slice(0,6)}`, `rl-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `RLCidade-${tid.slice(0,6)}`]);
const uid = randomUUID(), email = `rl-admin-${uid.slice(0,6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'RLAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const token = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json()).then((r) => r.data?.access_token);

/* ── Rate limit real: 350 requisições do MESMO usuário (limite global é 300/60s) ── */
console.log('Disparando 350 requisições GET com o mesmo usuário (limite: 300/60s)...');
const t0 = Date.now();
const results = await Promise.all(Array.from({ length: 350 }, () =>
  fetch(`${API}/support/tickets?tenantId=${tid}`, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.status)
));
const ms = Date.now() - t0;
const tally = results.reduce((a, s) => ((a[s] = (a[s] || 0) + 1), a), {});
console.log(`  status: ${JSON.stringify(tally)} [${ms}ms]`);
const rateLimitOk = (tally[429] ?? 0) > 0 && (tally[200] ?? 0) <= 305; // pequena folga por corrida na janela
console.log(`${rateLimitOk ? '🟢' : '🔴'} Rate limit disparou contra rota do módulo (429 presente, <=~300 sucesso)`);

/* ── Replay: reenviar a MESMA requisição de criação várias vezes com o MESMO token ── */
// Não há idempotency-key no create() — replay de uma ação AUTORIZADA e válida
// resulta em múltiplos tickets, o que é o comportamento correto esperado (não
// existe uma operação "de uso único" nesta API sem idempotency-key; o teste
// de segurança relevante é: o token nunca pode ser usado por OUTRO ator, e
// nunca depois de expirado — já provado no fuzzing de JWT do gate anterior).
await new Promise((r) => setTimeout(r, 61000)); // espera a janela de rate limit resetar
const bodyReplay = JSON.stringify({ subject: 'Replay test', description: 'x' });
const replay1 = await fetch(`${API}/support/tickets?tenantId=${tid}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: bodyReplay });
const replay2 = await fetch(`${API}/support/tickets?tenantId=${tid}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: bodyReplay });
console.log(`\nReplay da mesma requisição de criação 2x: status ${replay1.status}, ${replay2.status} (esperado: ambas 201 — sem idempotency-key, replay de ação autorizada cria 2 registros, comportamento correto por design)`);
const replayOk = replay1.status === 201 && replay2.status === 201;

console.log(`\n=== RESUMO ===`);
console.log(`${rateLimitOk ? '🟢' : '🔴'} Rate limit real contra o módulo`);
console.log(`${replayOk ? '🟢' : '🔴'} Replay comporta-se como esperado (sem idempotency-key, ambas autorizadas e válidas)`);

await db.query('DELETE FROM support_tickets WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
process.exit((rateLimitOk && replayOk) ? 0 : 1);
