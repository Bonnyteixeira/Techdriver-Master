// Chaos Engineering — dispara criação de tickets continuamente por N segundos
// (não tudo de uma vez) enquanto o script externo reinicia um container no
// meio do caminho. Usado tanto pro teste de restart do backend quanto do
// Postgres. Nunca lança em paralelo puro — sequencial com pequeno intervalo,
// pra garantir que HAJA operações em voo exatamente no instante do restart.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'ChaosLoad!2026';
const DURACAO_MS = Number(process.argv[2] || 20000);
const LABEL = process.argv[3] || 'chaos';

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
db.on('error', (e) => console.log(`  (conexão de apoio do script caiu — esperado se o Postgres for reiniciado: ${e.code})`));
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
  [tid, `CH-${LABEL}-${tid.slice(0,6)}`, `ch-${LABEL}-${tid.slice(0,6)}`, `${tid.slice(0,6)}@x.test`, `CHCidade-${LABEL}-${tid.slice(0,6)}`]);
const uid = randomUUID(), email = `ch-admin-${LABEL}-${uid.slice(0,6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'ChaosAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);

let token;
async function ensureToken() {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json()).catch(() => null);
  if (r?.data?.access_token) token = r.data.access_token;
}
await ensureToken();
console.log(`FIXTURE tenant=${tid}`);

const inicio = Date.now();
let enviadas = 0, sucesso = 0, falhaConexao = 0, outrasFalhas = 0;
const protocolos = [];

while (Date.now() - inicio < DURACAO_MS) {
  enviadas++;
  const i = enviadas;
  (async () => {
    try {
      if (!token) await ensureToken();
      const r = await fetch(`${API}/support/tickets?tenantId=${tid}`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ subject: `Chaos ${i}`, description: 'x', tipo: 'CHAMADO' }),
      });
      if (r.status < 300) {
        sucesso++;
        const body = await r.json().catch(() => null);
        if (body?.data?.protocolo) protocolos.push(body.data.protocolo);
      } else if (r.status >= 500 || r.status === 401) {
        outrasFalhas++;
        token = undefined; // força relogin — o restart pode ter invalidado
      }
    } catch {
      falhaConexao++;
      token = undefined;
    }
  })();
  await new Promise((res) => setTimeout(res, 80));
}
await new Promise((res) => setTimeout(res, 5000)); // drena requisições em voo

console.log(`RESULT enviadas=${enviadas} sucesso=${sucesso} falhaConexao=${falhaConexao} outrasFalhas=${outrasFalhas}`);

// Conexão de apoio nova pra checagem final — a original pode ter caído junto
// com o restart do Postgres (esperado, não é o que estamos validando aqui).
let dbFinal;
for (let tentativa = 0; tentativa < 15; tentativa++) {
  try {
    dbFinal = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
    await dbFinal.connect();
    break;
  } catch { await new Promise((res) => setTimeout(res, 2000)); dbFinal = null; }
}
if (!dbFinal) { console.log('DB indisponível para checagem final após 30s de tentativas'); process.exit(1); }

const emBanco = await dbFinal.query('SELECT protocolo FROM support_tickets WHERE tenant_id=$1', [tid]);
const protocolosBanco = emBanco.rows.map((r) => r.protocolo);
const duplicadosBanco = protocolosBanco.length - new Set(protocolosBanco).size;
const orfaosNulos = await dbFinal.query('SELECT count(*) FROM support_tickets WHERE tenant_id=$1 AND (protocolo IS NULL OR opened_by IS NULL)', [tid]);

console.log(`DB linhas=${emBanco.rows.length} duplicados=${duplicadosBanco} orfaos_campos_nulos=${orfaosNulos.rows[0].count}`);
console.log(`FIXTURE_CLEANUP tenant=${tid}`);

await dbFinal.end();
try { await db.end(); } catch { /* já pode estar fechada pelo restart */ }
