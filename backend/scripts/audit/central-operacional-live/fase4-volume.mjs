// Fase 4 — Volume Enterprise. Popula via SQL em lote (rápido, sem competir
// com o pool de conexões do backend) e mede p50/p95/p99 dos endpoints reais
// que a tela consome, na escala populada.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { Client } = require('pg');
const { execSync } = require('child_process');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'VolAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
db.on('error', (e) => console.error('[db error, ignorado]', e.message));
await db.connect();
const JWT_SECRET = execSync('docker exec techdriver_backend printenv JWT_SECRET').toString().trim();
function mintToken(sub, email, role, tenantId) { return jwt.sign({ sub, email, role, tenantId }, JWT_SECRET, { expiresIn: '30m' }); }
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'VOL-CO',$2,'vol@x.test','ATIVO','VolCidade','SP',now(),now())`, [tid, `vol-co-${tid.slice(0, 8)}`]);
const uid = randomUUID(), email = `voladmin-${uid.slice(0, 6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'VolAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const token = mintToken(uid, email, 'TENANT_ADMIN', tid);

function percentil(arr, p) { const s = [...arr].sort((a, b) => a - b); const idx = Math.min(s.length - 1, Math.floor((p / 100) * s.length)); return s[idx]; }

async function medir(nome, url) {
  const tempos = [];
  for (let i = 0; i < 15; i++) {
    const t0 = Date.now();
    const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    await r.json();
    tempos.push(Date.now() - t0);
    if (!r.ok) { console.log(`  AVISO: ${nome} retornou status ${r.status}`); }
  }
  console.log(`  ${nome}: p50=${percentil(tempos, 50)}ms p95=${percentil(tempos, 95)}ms p99=${percentil(tempos, 99)}ms (${tempos.length} amostras)`);
  return { nome, p50: percentil(tempos, 50), p95: percentil(tempos, 95), p99: percentil(tempos, 99) };
}

async function popular(totalMotoristas, totalCorridas) {
  console.log(`\nPopulando ${totalMotoristas} motoristas + ${totalMotoristas} veiculos + ${totalMotoristas} passageiros + ${totalCorridas} corridas...`);
  const t0 = Date.now();
  const LOTE = 1000;

  // motoristas + users em lote
  for (let i = 0; i < totalMotoristas; i += LOTE) {
    const n = Math.min(LOTE, totalMotoristas - i);
    const uRows = [], uVals = [], mRows = [], mVals = [];
    const userIds = [];
    for (let k = 0; k < n; k++) {
      const uu = randomUUID(), mm = randomUUID(), em = `volmot-${tid.slice(0, 4)}-${i + k}-${uu.slice(0, 5)}@x.test`;
      userIds.push({ uu, mm, em });
    }
    userIds.forEach((u, idx) => { const b = idx * 4; uRows.push(`($${b + 1},$${b + 2},'VolMot',$${b + 3},$${b + 4},'DRIVER','ATIVO',false,now(),now())`); uVals.push(u.uu, tid, u.em, hash); });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ${uRows.join(',')}`, uVals);
    userIds.forEach((u, idx) => { const b = idx * 5; mRows.push(`($${b + 1},$${b + 2},$${b + 3},'MotVol',$${b + 4},'11900000000',$${b + 5},'CidadeVol','SP','ATIVO',now(),now())`); mVals.push(u.mm, tid, u.uu, u.em, `CPFV${u.mm.slice(0, 9)}`); });
    await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ${mRows.join(',')}`, mVals);
  }

  // veiculos em lote (motorista_id nulo — não precisa vínculo pra teste de volume de listagem)
  for (let i = 0; i < totalMotoristas; i += LOTE) {
    const n = Math.min(LOTE, totalMotoristas - i);
    const rows = [], vals = [];
    for (let k = 0; k < n; k++) {
      const vv = randomUUID(); const b = k * 3;
      rows.push(`($${b + 1},$${b + 2},'Fiat','Argo',$${b + 3},2022,'Prata','ECONOMICO','ATIVO',now(),now())`);
      // placa única e DETERMINÍSTICA (índice global i+k, nunca aleatória) —
      // um sufixo aleatório de 7 hex colidiu de verdade em 10k linhas
      // (aniversário: ~18% de chance com esse espaço). base36 de até 100000
      // cabe em 4 caracteres (36^4 ≈ 1.68M), garante 0 colisão por construção.
      vals.push(vv, tid, `V${(i + k).toString(36).padStart(6, '0')}`.toUpperCase());
    }
    await db.query(`INSERT INTO veiculos (id,tenant_id,marca,modelo,placa,ano,cor,categoria,status,created_at,updated_at) VALUES ${rows.join(',')}`, vals);
  }

  // passageiros em lote
  for (let i = 0; i < totalMotoristas; i += LOTE) {
    const n = Math.min(LOTE, totalMotoristas - i);
    const uRows = [], uVals = [], pRows = [], pVals = [];
    const ids = [];
    for (let k = 0; k < n; k++) { const uu = randomUUID(), pp = randomUUID(), em = `volpax-${tid.slice(0, 4)}-${i + k}-${uu.slice(0, 5)}@x.test`; ids.push({ uu, pp, em }); }
    ids.forEach((u, idx) => { const b = idx * 4; uRows.push(`($${b + 1},$${b + 2},'VolPax',$${b + 3},$${b + 4},'PASSENGER','ATIVO',false,now(),now())`); uVals.push(u.uu, tid, u.em, hash); });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ${uRows.join(',')}`, uVals);
    ids.forEach((u, idx) => { const b = idx * 4; pRows.push(`($${b + 1},$${b + 2},$${b + 3},'PaxVol',$${b + 4},'11900000001','CidadeVol','ATIVO',now(),now())`); pVals.push(u.pp, tid, u.uu, u.em); });
    await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ${pRows.join(',')}`, pVals);
  }
  const primeiroPassageiro = await db.query('SELECT id FROM passageiros WHERE tenant_id=$1 LIMIT 1', [tid]);
  const pasId = primeiroPassageiro.rows[0].id;

  // corridas em lote
  for (let i = 0; i < totalCorridas; i += LOTE) {
    const n = Math.min(LOTE, totalCorridas - i);
    const rows = [], vals = [];
    for (let k = 0; k < n; k++) {
      const cc = randomUUID(); const b = k * 6;
      rows.push(`($${b + 1},$${b + 2},$${b + 3},'FINALIZADA','Origem Vol',-21.6,-48.5,$${b + 4},$${b + 5},$${b + 6})`);
      const createdAt = new Date(Date.now() - Math.random() * 30 * 86400000);
      vals.push(cc, tid, pasId, 'Destino Vol', createdAt.toISOString(), createdAt.toISOString());
    }
    await db.query(`INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at) VALUES ${rows.join(',')}`, vals);
  }
  console.log(`  população concluída em ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

async function limparDadosMassa() {
  await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM veiculos WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM passageiros WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM motoristas WHERE tenant_id=$1', [tid]);
  await db.query(`DELETE FROM users WHERE tenant_id=$1 AND email NOT LIKE 'voladmin-%'`, [tid]);
}

for (const N of [10000, 50000, 100000]) {
  await limparDadosMassa();
  await popular(N, N);
  const counts = await db.query('SELECT (SELECT count(*) FROM motoristas WHERE tenant_id=$1) m, (SELECT count(*) FROM corridas WHERE tenant_id=$1) c, (SELECT count(*) FROM passageiros WHERE tenant_id=$1) p', [tid]);
  console.log(`  confirmado no banco: motoristas=${counts.rows[0].m} corridas=${counts.rows[0].c} passageiros=${counts.rows[0].p}`);
  console.log(`Medindo latência das 6 chamadas reais do mapa em N=${N}:`);
  await medir('GET /motoristas (limit 300, capado)', `${API}/motoristas?tenantId=${tid}&limit=300`);
  await medir('GET /passageiros (limit 300)', `${API}/passageiros?tenantId=${tid}&limit=300`);
  await medir('GET /veiculos (limit 300)', `${API}/veiculos?tenantId=${tid}&limit=300`);
  await medir('GET /corridas (limit 300, capado em 100)', `${API}/corridas?tenantId=${tid}&limit=300`);
  await medir('GET /corridas com filtro status=FINALIZADA', `${API}/corridas?tenantId=${tid}&status=FINALIZADA&limit=100`);
  await medir('GET /tracking/drivers/positions', `${API}/tracking/drivers/positions?tenantId=${tid}`);
}

await limparDadosMassa();
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
console.log('\nFixture de volume limpa.');
await db.end();
