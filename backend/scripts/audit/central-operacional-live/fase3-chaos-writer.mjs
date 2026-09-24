// Fase 3 (chaos) — escritor contínuo de GPS + corridas via HTTP (nunca via
// conexão direta ao Postgres) durante a janela em que backend/Postgres/Redis
// são reiniciados por fora (docker restart). Só usa uma conexão pg.Client
// pontual pro setup e outra pontual pro relatório final — nenhuma delas fica
// aberta durante os restarts, então a queda da conexão do PRÓPRIO Postgres
// não derruba o harness (1ª tentativa: derrubou, por isso o redesenho).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { Client } = require('pg');
const { execSync } = require('child_process');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'ChaosAudit!2026';
const DB_OPTS = { host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' };

async function withDb(fn) {
  const db = new Client(DB_OPTS);
  db.on('error', (e) => console.error('[db client error, ignorado — conexão pontual]', e.message));
  await db.connect();
  try { return await fn(db); } finally { await db.end().catch(() => {}); }
}

const JWT_SECRET = execSync('docker exec techdriver_backend printenv JWT_SECRET').toString().trim();
function mintToken(sub, email, role, tenantId) { return jwt.sign({ sub, email, role, tenantId }, JWT_SECRET, { expiresIn: '30m' }); }

const hash = await argon2.hash(PW, { type: argon2.argon2id });
const tid = randomUUID();
const N_DRIVERS = 5;
const drivers = [];
let pasId, pasToken;

await withDb(async (db) => {
  await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'CHAOS-CO',$2,'chaos@x.test','ATIVO','ChaosCidade','SP',now(),now())`, [tid, `chaos-co-${tid.slice(0, 8)}`]);
  for (let i = 0; i < N_DRIVERS; i++) {
    const uid = randomUUID(), motId = randomUUID(), email = `chaosdrv-${i}-${uid.slice(0, 5)}@x.test`;
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'ChaosDrv',$3,$4,'DRIVER','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
    await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ($1,$2,$3,'MotChaos',$4,'11900000000',$5,'CidadeChaos','SP','ATIVO',now(),now())`, [motId, tid, uid, email, `CPFCH${motId.slice(0, 8)}`]);
    drivers.push({ uid, motId, email, token: mintToken(uid, email, 'DRIVER', tid) });
  }
  const pasUid = randomUUID();
  pasId = randomUUID();
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'ChaosPax',$3,$4,'PASSENGER','ATIVO',false,now(),now())`, [pasUid, tid, `chaospax-${pasUid.slice(0, 6)}@x.test`, hash]);
  await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ($1,$2,$3,'ChaosPaxSeed',$4,'11900000001','CidadeChaos','ATIVO',now(),now())`, [pasId, tid, pasUid, `chaospaxseed-${pasId.slice(0, 6)}@x.test`]);
  pasToken = mintToken(pasUid, `chaospax-${pasUid.slice(0, 6)}@x.test`, 'PASSENGER', tid);
});

console.log(`TENANT_ID=${tid}`);
const DURACAO_MS = Number(process.argv[2] || 75000);
console.log(`Iniciando escrita contínua por ${DURACAO_MS / 1000}s (GPS a cada 500ms por motorista + 1 corrida a cada 2s) — só via HTTP, resiliente a queda de container...`);

const inicio = Date.now();
let gpsOk = 0, gpsFalhaHttp = 0, gpsErroRede = 0;
let corridaOk = 0, corridaFalhaHttp = 0, corridaErroRede = 0;

async function gpsLoop(driver) {
  while (Date.now() - inicio < DURACAO_MS) {
    try {
      const r = await fetch(`${API}/tracking/location`, {
        method: 'POST', headers: { authorization: `Bearer ${driver.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ latitude: -21.6 + Math.random() * 0.01, longitude: -48.5 + Math.random() * 0.01, recordedAt: new Date().toISOString() }),
      });
      if (r.ok) gpsOk++; else gpsFalhaHttp++;
    } catch { gpsErroRede++; }
    await new Promise((res) => setTimeout(res, 500));
  }
}
async function corridaLoop() {
  while (Date.now() - inicio < DURACAO_MS) {
    try {
      const r = await fetch(`${API}/corridas`, {
        method: 'POST', headers: { authorization: `Bearer ${pasToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId: tid, passageiroId: pasId, origemEndereco: 'Origem Chaos', origemLat: -21.6, origemLng: -48.5, destinoEndereco: 'Destino Chaos', destinoLat: -21.61, destinoLng: -48.51 }),
      });
      if (r.ok) corridaOk++; else corridaFalhaHttp++;
    } catch { corridaErroRede++; }
    await new Promise((res) => setTimeout(res, 2000));
  }
}

await Promise.all([...drivers.map(gpsLoop), corridaLoop()]);

console.log(`\n=== FIM DA ESCRITA (${DURACAO_MS / 1000}s) ===`);
console.log(`GPS: ok=${gpsOk} falha_http=${gpsFalhaHttp} erro_rede=${gpsErroRede}`);
console.log(`Corridas: ok=${corridaOk} falha_http=${corridaFalhaHttp} erro_rede=${corridaErroRede}`);

// Pequena espera pra garantir que qualquer container em restart tardio já subiu.
await new Promise((r) => setTimeout(r, 3000));

await withDb(async (db) => {
  const corridasCheck = await db.query(`SELECT count(*)::int c, count(*) FILTER (WHERE passageiro_id IS NULL OR tenant_id IS NULL OR status IS NULL)::int corrompidas FROM corridas WHERE tenant_id=$1`, [tid]);
  const gpsCheck = await db.query(`SELECT count(*)::int c, count(*) FILTER (WHERE driver_id IS NULL OR tenant_id IS NULL OR latitude IS NULL OR longitude IS NULL)::int corrompidas FROM tracking_locations WHERE tenant_id=$1`, [tid]);
  console.log(`\nIntegridade pós-chaos: corridas persistidas=${corridasCheck.rows[0].c} (corrompidas=${corridasCheck.rows[0].corrompidas}) | GPS persistidos=${gpsCheck.rows[0].c} (corrompidos=${gpsCheck.rows[0].corrompidas})`);
  console.log(`${corridasCheck.rows[0].corrompidas === 0 && gpsCheck.rows[0].corrompidas === 0 ? '🟢 PROVADO' : '🔴 FALHOU'} — 0 registro corrompido/parcial no banco após os restarts`);
  const diffCorridas = corridaOk - corridasCheck.rows[0].c;
  console.log(`Corridas: sucessos HTTP=${corridaOk} vs persistidas no banco=${corridasCheck.rows[0].c} → diferença=${diffCorridas}`);
  console.log(`${diffCorridas === 0 ? '🟢 PROVADO' : '🟡 REVISAR'} — 0 perda silenciosa (sucesso HTTP sem persistência) ${diffCorridas !== 0 ? '(diferença pode ser corrida ainda em voo no momento do corte, não necessariamente perda real)' : ''}`);

  await db.query('DELETE FROM tracking_locations WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM passageiros WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM motoristas WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
});
