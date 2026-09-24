// Concorrência real: N criações simultâneas de ticket no mesmo tenant, mesmo
// tipo (CHAMADO) — protocolo é gerado via count()+1, não atômico. Objetivo:
// provar (ou refutar) protocolo duplicado, 500s, e perda de registros.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'ConcSuporte!2026';
const N = Number(process.argv[2] || 100);
const N_ADMINS = Math.max(5, Math.ceil(N / 15));

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
  [tid, `CS-${tid.slice(0,6)}`, `cs-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `CSCidade-${tid.slice(0,6)}`]);

const admins = [];
for (let i = 0; i < N_ADMINS; i++) {
  const uid = randomUUID(), email = `cs-admin-${i}-${uid.slice(0,6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'CSAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
  admins.push(email);
}
const tokens = [];
for (const email of admins) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  if (r.data?.access_token) tokens.push(r.data.access_token);
  await new Promise((res) => setTimeout(res, 30));
}

const t0 = Date.now();
const results = await Promise.all(Array.from({ length: N }, (_, i) => {
  const token = tokens[i % tokens.length];
  return fetch(`${API}/support/tickets?tenantId=${tid}`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ subject: `Conc ${i}`, description: 'x', tipo: 'CHAMADO' }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
}));
const ms = Date.now() - t0;

const tally = results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
const has5xx = results.some((r) => r.status >= 500);
const protocolos = results.filter((r) => r.status < 300).map((r) => r.body?.data?.protocolo).filter(Boolean);
const protocolosUnicos = new Set(protocolos);
const duplicados = protocolos.length - protocolosUnicos.size;

const contagemBanco = await db.query('SELECT count(*) FROM support_tickets WHERE tenant_id=$1', [tid]);
const protocolosBanco = await db.query('SELECT protocolo, count(*) c FROM support_tickets WHERE tenant_id=$1 GROUP BY protocolo HAVING count(*) > 1', [tid]);

console.log(`N=${N} (${N_ADMINS} admins, ${tokens.length} autenticados): ${Object.entries(tally).map(([k, v]) => `${k}×${v}`).join(' ')}  [${ms}ms]`);
console.log(`  linhas criadas no banco: ${contagemBanco.rows[0].count} / ${N} solicitadas`);
console.log(`  protocolos retornados: ${protocolos.length}, únicos: ${protocolosUnicos.size}, duplicados (na resposta HTTP): ${duplicados}`);
console.log(`  protocolos duplicados NO BANCO (grupo por protocolo): ${protocolosBanco.rows.length}`);
if (protocolosBanco.rows.length > 0) console.log('  ', JSON.stringify(protocolosBanco.rows));
console.log(`  5xx: ${has5xx ? '❌ SIM' : '✅ NÃO'}`);

await db.query('DELETE FROM ticket_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE tenant_id = $1)', [tid]);
await db.query('DELETE FROM support_tickets WHERE tenant_id = $1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id = $1', [tid]);
await db.query('DELETE FROM tenants WHERE id = $1', [tid]);
await db.end();
process.exit((has5xx || protocolosBanco.rows.length > 0 || Number(contagemBanco.rows[0].count) !== N) ? 1 : 0);
