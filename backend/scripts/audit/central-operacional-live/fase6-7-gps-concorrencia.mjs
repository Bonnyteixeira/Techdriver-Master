// FASE 6 — GPS em escala (100/500/1000 motoristas simultâneos)
// FASE 7 — concorrência (100/500/1000 corridas simultâneas) com p50/p95/p99
//
// Nota metodológica: a 1ª versão deste script autenticava via POST /auth/login
// real por motorista/passageiro — todos os logins vêm da mesma máquina/IP de
// teste, e /auth/login é rate-limited por IP (20/60s, correto: rota não
// autenticada, PerUserThrottlerGuard cai em `ip:${req.ip}`). Isso limitava
// TODOS os testes a ~20 sucessos, mascarando o que realmente queríamos medir
// (GPS/corridas). Rotas AUTENTICADAS são limitadas POR USUÁRIO
// (PerUserThrottlerGuard → `user:${jwt.sub}`, ver common/guards/per-user-
// throttler.guard.ts) — cada motorista tem seu próprio orçamento. Em vez de
// autenticar via HTTP, este script assina localmente um JWT por usuário com o
// MESMO JWT_SECRET do backend (lido do próprio .env), reproduzindo
// exatamente o payload que POST /auth/login emitiria — JwtStrategy.validate
// revalida sub/role/tenant/status contra o banco a cada request, então um
// token forjado só passa se o usuário REAL existir e estiver ATIVO (não é
// bypass de autenticação, é só pular a chamada HTTP de login em si).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const { Client } = require('pg');
const fs = require('fs');
const { randomUUID } = await import('node:crypto');

// O container roda com o JWT_SECRET definido no ambiente do docker-compose,
// que pode divergir do arquivo .env local do host (foi exatamente o caso
// nesta auditoria — achado de processo, corrigido antes de reportar qualquer
// coisa como falha do produto). Lê o valor real de dentro do container.
const { execSync } = require('child_process');
const JWT_SECRET = execSync('docker exec techdriver_backend printenv JWT_SECRET').toString().trim();
if (!JWT_SECRET) throw new Error('JWT_SECRET não encontrado no container techdriver_backend');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'GpsAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

function mintToken(sub, email, role, tenantId) {
  return jwt.sign({ sub, email, role, tenantId }, JWT_SECRET, { expiresIn: '15m' });
}

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'GPS-CO',$2,'gpsco@x.test','ATIVO','GpsCidade','SP',now(),now())`, [tid, `gps-co-${tid.slice(0, 8)}`]);

function percentil(arr, p) { const s = [...arr].sort((a, b) => a - b); const idx = Math.min(s.length - 1, Math.floor((p / 100) * s.length)); return s[idx]; }

// ── Sanidade: 1 token forjado com sub inexistente deve ser rejeitado (prova
// que a revalidação contra o banco realmente roda, não é bypass) ──────────
console.log('--- Sanidade do JWT local: sub inexistente deve ser rejeitado ---');
{
  const tokenFalso = mintToken(randomUUID(), 'nao-existe@x.test', 'DRIVER', tid);
  const r = await fetch(`${API}/tracking/location`, { method: 'POST', headers: { authorization: `Bearer ${tokenFalso}`, 'content-type': 'application/json' }, body: JSON.stringify({ latitude: -21.6, longitude: -48.5, recordedAt: new Date().toISOString() }) });
  console.log(`  ${r.status === 401 ? '🟢 PROVADO' : '🔴 FALHOU'} — token com sub inexistente rejeitado (status=${r.status}, esperado 401)\n`);
}

async function criarMotoristas(n) {
  const motoristas = [];
  for (let k = 0; k < n; k++) {
    const uid = randomUUID(), motId = randomUUID(), email = `gpsdrv-${tid.slice(0, 4)}-${k}-${uid.slice(0, 5)}@x.test`;
    motoristas.push({ uid, motId, email, token: mintToken(uid, email, 'DRIVER', tid) });
  }
  const uParts = [], uVals = [];
  motoristas.forEach((m, idx) => { const b = idx * 4; uParts.push(`($${b + 1},$${b + 2},'GpsDrv',$${b + 3},$${b + 4},'DRIVER','ATIVO',false,now(),now())`); uVals.push(m.uid, tid, m.email, hash); });
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ${uParts.join(',')}`, uVals);
  const mParts = [], mVals = [];
  motoristas.forEach((m, idx) => { const b = idx * 5; mParts.push(`($${b + 1},$${b + 2},$${b + 3},'MotSeed',$${b + 4},'11900000000',$${b + 5},'CidadeGps','SP','ATIVO',now(),now())`); mVals.push(m.motId, tid, m.uid, m.email, `CPF${m.motId.slice(0, 9)}`); });
  await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ${mParts.join(',')}`, mVals);
  return motoristas;
}

console.log('=== FASE 6 — GPS em escala (tokens assinados localmente, 0 gargalo de login) ===\n');
for (const n of [100, 500, 1000]) {
  const motoristas = await criarMotoristas(n);
  const tempos = [];
  const t0 = Date.now();
  const resultadosPost = await Promise.all(motoristas.map(async (m) => {
    const lat = -21.6 + (Math.random() - 0.5) * 0.1;
    const lng = -48.5 + (Math.random() - 0.5) * 0.1;
    const tIni = Date.now();
    const r = await fetch(`${API}/tracking/location`, {
      method: 'POST', headers: { authorization: `Bearer ${m.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ latitude: lat, longitude: lng, recordedAt: new Date().toISOString() }),
    });
    tempos.push(Date.now() - tIni);
    return { driverId: m.motId, status: r.status, lat, lng };
  }));
  const ms = Date.now() - t0;
  const status = {};
  resultadosPost.forEach((r) => { status[r.status] = (status[r.status] || 0) + 1; });
  const posicoes = await db.query('SELECT driver_id, latitude, longitude FROM tracking_locations WHERE tenant_id=$1', [tid]);
  const porMotorista = new Map(posicoes.rows.map((r) => [r.driver_id, r]));
  let posicaoErrada = 0;
  for (const r of resultadosPost.filter((r) => r.status === 201 || r.status === 200)) {
    const salvo = porMotorista.get(r.driverId);
    if (!salvo || Math.abs(Number(salvo.latitude) - r.lat) > 0.0001 || Math.abs(Number(salvo.longitude) - r.lng) > 0.0001) posicaoErrada++;
  }
  const sucesso = (status[201] || 0) + (status[200] || 0);
  const semPosicao = sucesso - posicoes.rows.length;
  console.log(`N=${n}: status=${JSON.stringify(status)} em ${ms}ms | throughput=${(n / (ms / 1000)).toFixed(1)}/s | p50=${percentil(tempos, 50)}ms p95=${percentil(tempos, 95)}ms p99=${percentil(tempos, 99)}ms`);
  console.log(`  sucesso=${sucesso}/${n} | linhas_no_banco=${posicoes.rows.length} | posicoes_erradas_ou_trocadas=${posicaoErrada}`);
  console.log(`  ${sucesso === n && semPosicao === 0 && posicaoErrada === 0 ? '🟢 PROVADO' : '🔴 FALHOU'} — N=${n}: 0 perda, 0 duplicação, 0 troca de motorista\n`);
  await db.query('DELETE FROM tracking_locations WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM motoristas WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
}

console.log('\n=== FASE 7 — corridas simultâneas (100/500/1000), tokens assinados localmente ===\n');
async function criarPassageiros(n) {
  const passageiros = [];
  for (let k = 0; k < n; k++) {
    const uid = randomUUID(), pasId = randomUUID(), email = `gpspax-${tid.slice(0, 4)}-${k}-${uid.slice(0, 5)}@x.test`;
    passageiros.push({ uid, pasId, email, token: mintToken(uid, email, 'PASSENGER', tid) });
  }
  const uParts = [], uVals = [];
  passageiros.forEach((p, idx) => { const b = idx * 4; uParts.push(`($${b + 1},$${b + 2},'GpsPax',$${b + 3},$${b + 4},'PASSENGER','ATIVO',false,now(),now())`); uVals.push(p.uid, tid, p.email, hash); });
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ${uParts.join(',')}`, uVals);
  const pParts = [], pVals = [];
  passageiros.forEach((p, idx) => { const b = idx * 4; pParts.push(`($${b + 1},$${b + 2},$${b + 3},'PaxSeed',$${b + 4},'11900000001','CidadeGps','ATIVO',now(),now())`); pVals.push(p.pasId, tid, p.uid, p.email); });
  await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ${pParts.join(',')}`, pVals);
  return passageiros;
}

for (const n of [100, 500, 1000]) {
  const passageiros = await criarPassageiros(n);
  const t0 = Date.now();
  const tempos = [];
  const resultados = await Promise.all(passageiros.map(async (p) => {
    const tIni = Date.now();
    const r = await fetch(`${API}/corridas`, {
      method: 'POST', headers: { authorization: `Bearer ${p.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ tenantId: tid, passageiroId: p.pasId, origemEndereco: 'Origem Concorrencia', origemLat: -21.6, origemLng: -48.5, destinoEndereco: 'Destino Concorrencia', destinoLat: -21.61, destinoLng: -48.51 }),
    });
    tempos.push(Date.now() - tIni);
    return r.status;
  }));
  const status = {};
  resultados.forEach((s) => { status[s] = (status[s] || 0) + 1; });
  const sucesso = (status[201] || 0) + (status[200] || 0);
  const ms = Date.now() - t0;
  const noBanco = await db.query('SELECT count(*)::int c, count(DISTINCT id)::int cd, count(DISTINCT protocolo)::int cp FROM corridas WHERE tenant_id=$1', [tid]).catch(() => null);
  const contagem = noBanco ?? (await db.query('SELECT count(*)::int c, count(DISTINCT id)::int cd FROM corridas WHERE tenant_id=$1', [tid]));
  console.log(`N=${n}: status=${JSON.stringify(status)} em ${ms}ms | throughput=${(n / (ms / 1000)).toFixed(1)}/s | p50=${percentil(tempos, 50)}ms p95=${percentil(tempos, 95)}ms p99=${percentil(tempos, 99)}ms`);
  console.log(`  no banco: total=${contagem.rows[0].c} distintas=${contagem.rows[0].cd}${contagem.rows[0].cp !== undefined ? ` protocolos_distintos=${contagem.rows[0].cp}` : ''}`);
  const okContagem = contagem.rows[0].c === contagem.rows[0].cd && contagem.rows[0].c === sucesso;
  console.log(`  ${okContagem ? '🟢 PROVADO' : '🔴 FALHOU'} — N=${n}: banco reflete exatamente os ${sucesso} sucessos, sem duplicar id\n`);
  await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM passageiros WHERE tenant_id=$1', [tid]);
  await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
}

await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
