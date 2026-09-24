// Fase 4 — rodada isolada de N=100000 (índice temporário já criado por fora
// pra evitar o achado F-04 travar a limpeza).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { Client } = require('pg');
const { execSync } = require('child_process');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'Vol100kAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
db.on('error', (e) => console.error('[db error, ignorado]', e.message));
await db.connect();
const JWT_SECRET = execSync('docker exec techdriver_backend printenv JWT_SECRET').toString().trim();
function mintToken(sub, email, role, tenantId) { return jwt.sign({ sub, email, role, tenantId }, JWT_SECRET, { expiresIn: '30m' }); }
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'VOL100K-CO',$2,'vol100k@x.test','ATIVO','Vol100kCidade','SP',now(),now())`, [tid, `vol100k-co-${tid.slice(0, 8)}`]);
const uid = randomUUID(), email = `vol100kadmin-${uid.slice(0, 6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'Vol100kAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const token = mintToken(uid, email, 'TENANT_ADMIN', tid);

function percentil(arr, p) { const s = [...arr].sort((a, b) => a - b); const idx = Math.min(s.length - 1, Math.floor((p / 100) * s.length)); return s[idx]; }
async function medir(nome, url) {
  const tempos = [];
  for (let i = 0; i < 15; i++) {
    const t0 = Date.now();
    const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    await r.json();
    tempos.push(Date.now() - t0);
    if (!r.ok) console.log(`  AVISO: ${nome} retornou status ${r.status}`);
  }
  console.log(`  ${nome}: p50=${percentil(tempos, 50)}ms p95=${percentil(tempos, 95)}ms p99=${percentil(tempos, 99)}ms`);
}

const N = 100000;
console.log(`Populando ${N} motoristas + veiculos + passageiros + corridas...`);
const t0 = Date.now();
const LOTE = 1000;
for (let i = 0; i < N; i += LOTE) {
  const n = Math.min(LOTE, N - i);
  const uRows = [], uVals = [], mRows = [], mVals = [];
  const ids = [];
  for (let k = 0; k < n; k++) ids.push({ uu: randomUUID(), mm: randomUUID(), em: `v100kmot-${tid.slice(0, 4)}-${i + k}-${randomUUID().slice(0, 5)}@x.test` });
  ids.forEach((u, idx) => { const b = idx * 4; uRows.push(`($${b + 1},$${b + 2},'V100kMot',$${b + 3},$${b + 4},'DRIVER','ATIVO',false,now(),now())`); uVals.push(u.uu, tid, u.em, hash); });
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ${uRows.join(',')}`, uVals);
  ids.forEach((u, idx) => { const b = idx * 5; mRows.push(`($${b + 1},$${b + 2},$${b + 3},'MotV100k',$${b + 4},'11900000000',$${b + 5},'CidadeV100k','SP','ATIVO',now(),now())`); mVals.push(u.mm, tid, u.uu, u.em, `CPFV1${u.mm.slice(0, 8)}`); });
  await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ${mRows.join(',')}`, mVals);
}
for (let i = 0; i < N; i += LOTE) {
  const n = Math.min(LOTE, N - i);
  const rows = [], vals = [];
  for (let k = 0; k < n; k++) { const vv = randomUUID(); const b = k * 3; rows.push(`($${b + 1},$${b + 2},'Fiat','Argo',$${b + 3},2022,'Prata','ECONOMICO','ATIVO',now(),now())`); vals.push(vv, tid, `W${(i + k).toString(36).padStart(6, '0')}`.toUpperCase()); }
  await db.query(`INSERT INTO veiculos (id,tenant_id,marca,modelo,placa,ano,cor,categoria,status,created_at,updated_at) VALUES ${rows.join(',')}`, vals);
}
for (let i = 0; i < N; i += LOTE) {
  const n = Math.min(LOTE, N - i);
  const uRows = [], uVals = [], pRows = [], pVals = [];
  const ids = [];
  for (let k = 0; k < n; k++) ids.push({ uu: randomUUID(), pp: randomUUID(), em: `v100kpax-${tid.slice(0, 4)}-${i + k}-${randomUUID().slice(0, 5)}@x.test` });
  ids.forEach((u, idx) => { const b = idx * 4; uRows.push(`($${b + 1},$${b + 2},'V100kPax',$${b + 3},$${b + 4},'PASSENGER','ATIVO',false,now(),now())`); uVals.push(u.uu, tid, u.em, hash); });
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ${uRows.join(',')}`, uVals);
  ids.forEach((u, idx) => { const b = idx * 4; pRows.push(`($${b + 1},$${b + 2},$${b + 3},'PaxV100k',$${b + 4},'11900000001','CidadeV100k','ATIVO',now(),now())`); pVals.push(u.pp, tid, u.uu, u.em); });
  await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ${pRows.join(',')}`, pVals);
}
const primeiroPassageiro = await db.query('SELECT id FROM passageiros WHERE tenant_id=$1 LIMIT 1', [tid]);
const pasId = primeiroPassageiro.rows[0].id;
for (let i = 0; i < N; i += LOTE) {
  const n = Math.min(LOTE, N - i);
  const rows = [], vals = [];
  for (let k = 0; k < n; k++) {
    const cc = randomUUID(); const b = k * 6;
    rows.push(`($${b + 1},$${b + 2},$${b + 3},'FINALIZADA','Origem V100k',-21.6,-48.5,$${b + 4},$${b + 5},$${b + 6})`);
    const createdAt = new Date(Date.now() - Math.random() * 30 * 86400000);
    vals.push(cc, tid, pasId, 'Destino V100k', createdAt.toISOString(), createdAt.toISOString());
  }
  await db.query(`INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at) VALUES ${rows.join(',')}`, vals);
}
console.log(`  população concluída em ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const counts = await db.query('SELECT (SELECT count(*) FROM motoristas WHERE tenant_id=$1) m, (SELECT count(*) FROM corridas WHERE tenant_id=$1) c, (SELECT count(*) FROM passageiros WHERE tenant_id=$1) p, (SELECT count(*) FROM veiculos WHERE tenant_id=$1) v', [tid]);
console.log(`  confirmado no banco: motoristas=${counts.rows[0].m} corridas=${counts.rows[0].c} passageiros=${counts.rows[0].p} veiculos=${counts.rows[0].v}`);

console.log(`Medindo latência das 6 chamadas reais do mapa em N=${N}:`);
await medir('GET /motoristas (limit 300, capado)', `${API}/motoristas?tenantId=${tid}&limit=300`);
await medir('GET /passageiros (limit 300)', `${API}/passageiros?tenantId=${tid}&limit=300`);
await medir('GET /veiculos (limit 300)', `${API}/veiculos?tenantId=${tid}&limit=300`);
await medir('GET /corridas (limit 300, capado em 100)', `${API}/corridas?tenantId=${tid}&limit=300`);
await medir('GET /corridas com filtro status=FINALIZADA', `${API}/corridas?tenantId=${tid}&status=FINALIZADA&limit=100`);
await medir('GET /tracking/drivers/positions', `${API}/tracking/drivers/positions?tenantId=${tid}`);

console.log('\nLimpando fixture de 100k (índice temporário já ativo por fora)...');
const tLimpeza = Date.now();
await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM veiculos WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM passageiros WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM motoristas WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
console.log(`  limpeza concluída em ${((Date.now() - tLimpeza) / 1000).toFixed(1)}s`);
await db.end();
