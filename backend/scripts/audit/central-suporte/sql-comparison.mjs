// Gate Final — compara KPIs devolvidos pela API (Dashboard/tickets/stats) com
// a mesma métrica calculada via SQL independente direto no Postgres. Cria uma
// massa conhecida (30 tickets com status/prioridade controlados) num tenant
// novo, e verifica que API === SQL, diferença 0%.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const speakeasy = require('speakeasy');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'SqlCompare!2026';

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

// GET /support/tickets/stats exige papel Matriz (MASTER/SUPER/SUPPORT_ADMIN)
// — cria um SUPPORT_ADMIN real, completando o MFA obrigatório (mesmo fluxo
// real do app), só pra ler o KPI a comparar.
const supportAdminId = randomUUID(), supportAdminEmail = `sq-supportadmin-${supportAdminId.slice(0,6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,NULL,'SQ SupportAdmin',$2,$3,'SUPPORT_ADMIN','ATIVO',false,now(),now())`, [supportAdminId, supportAdminEmail, hash]);
async function loginComMfa(email) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  if (r.data?.access_token) return r.data.access_token;
  const start = await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: r.data.tempToken }) }).then((r) => r.json());
  const code = speakeasy.totp({ secret: start.data.secret, encoding: 'base32' });
  const done = await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: r.data.tempToken, code }) }).then((r) => r.json());
  return done.data?.access_token;
}
const supportAdminToken = await loginComMfa(supportAdminEmail);

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
  [tid, `SQ-${tid.slice(0,6)}`, `sq-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `SQCidade-${tid.slice(0,6)}`]);
const uid = randomUUID(), email = `sq-admin-${uid.slice(0,6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'SQAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const token = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json()).then((r) => r.data?.access_token);

// Massa conhecida: 30 tickets — 12 ABERTO, 10 EM_ATENDIMENTO, 5 RESOLVIDO, 3 CRITICA-em-aberto
const plano = [
  ...Array(12).fill({ priority: 'MEDIA' }),
  ...Array(10).fill({ priority: 'ALTA' }),
  ...Array(5).fill({ priority: 'BAIXA' }),
  ...Array(3).fill({ priority: 'CRITICA' }),
];
const criados = [];
for (const [i, p] of plano.entries()) {
  const r = await fetch(`${API}/support/tickets?tenantId=${tid}`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ subject: `SQL Compare ${i}`, description: 'x', priority: p.priority }),
  }).then((r) => r.json());
  criados.push(r.data);
}
// resolve os 10 de prioridade ALTA (deixa os outros em ABERTO)
for (const t of criados.filter((t) => t.priority === 'ALTA')) {
  await fetch(`${API}/support/tickets/${t.id}/resolve`, { method: 'PATCH', headers: { authorization: `Bearer ${supportAdminToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ resolutionNotes: 'ok' }) });
}

// API: GET /support/tickets/stats (exige papel Matriz)
const statsApi = await fetch(`${API}/support/tickets/stats?tenantId=${tid}`, { headers: { authorization: `Bearer ${supportAdminToken}` } }).then((r) => r.json()).then((r) => r.data);

// SQL independente — mesma lógica, escrita do zero contra o banco direto
const sqlTotal = await db.query('SELECT count(*) c FROM support_tickets WHERE tenant_id=$1', [tid]);
const sqlAbertos = await db.query(`SELECT count(*) c FROM support_tickets WHERE tenant_id=$1 AND status='ABERTO'`, [tid]);
const sqlEmAtend = await db.query(`SELECT count(*) c FROM support_tickets WHERE tenant_id=$1 AND status='EM_ATENDIMENTO'`, [tid]);
const sqlResolvidos = await db.query(`SELECT count(*) c FROM support_tickets WHERE tenant_id=$1 AND status='RESOLVIDO'`, [tid]);
const sqlCriticos = await db.query(`SELECT count(*) c FROM support_tickets WHERE tenant_id=$1 AND priority='CRITICA' AND status != 'FECHADO'`, [tid]);

const comparacoes = [
  ['total', Number(sqlTotal.rows[0].c), statsApi.total],
  ['abertos', Number(sqlAbertos.rows[0].c), statsApi.abertos],
  ['emAtendimento', Number(sqlEmAtend.rows[0].c), statsApi.emAtendimento],
  ['resolvidos', Number(sqlResolvidos.rows[0].c), statsApi.resolvidos],
  ['criticos', Number(sqlCriticos.rows[0].c), statsApi.criticos],
];

console.log('\n=== API vs SQL independente ===');
let divergencias = 0;
for (const [nome, sql, api] of comparacoes) {
  const igual = sql === api;
  if (!igual) divergencias++;
  console.log(`${igual ? '🟢' : '🔴'} ${nome}: SQL=${sql} API=${api} ${igual ? '(igual)' : '(DIVERGENTE)'}`);
}
console.log(`\nDivergências: ${divergencias}/${comparacoes.length}`);

await db.query('DELETE FROM ticket_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE tenant_id=$1)', [tid]);
await db.query('DELETE FROM support_tickets WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE id=$1', [supportAdminId]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
process.exit(divergencias > 0 ? 1 : 0);
