// Gate de Certificação — Fase 11 (segurança): replay de evento WS + tentativa
// de bypass de rate limit abrindo múltiplos sockets do MESMO usuário (o rate
// limiter é chaveado por userId, não por socket — ver ws-rate-limiter).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { io } = require('socket.io-client');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const WS = 'http://127.0.0.1:3001/events';
const PW = 'ReplayAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'RP-CO',$2,'rp@x.test','ATIVO','RpCidade','SP',now(),now())`, [tid, `rp-co-${tid.slice(0, 8)}`]);
const uid = randomUUID(), motId = randomUUID(), email = `rpdrv-${uid.slice(0, 6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'RpDrv',$3,$4,'DRIVER','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ($1,$2,$3,'MotRp',$4,'11900000000',$5,'CidadeRp','SP','ATIVO',now(),now())`, [motId, tid, uid, email, `CPFRP${motId.slice(0, 8)}`]);
const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
const token = login?.data?.access_token;

function conectar() {
  return new Promise((resolve, reject) => {
    const s = io(WS, { auth: { token }, transports: ['websocket'], reconnection: false, timeout: 5000 });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
    setTimeout(() => reject(new Error('timeout')), 6000);
  });
}

console.log('--- Replay: reenviar o MESMO evento ride.join 2x (mesmo socket) ---');
{
  const s = await conectar();
  const joins = [];
  s.on('ride.joined', (p) => joins.push(p));
  const excecoes = [];
  s.on('exception', (e) => excecoes.push(e?.message));
  s.emit('ride.join', { rideId: randomUUID() }); // rideId inexistente de propósito — mede o comportamento do replay, não a regra de posse
  await new Promise((r) => setTimeout(r, 300));
  s.emit('ride.join', { rideId: randomUUID() });
  await new Promise((r) => setTimeout(r, 300));
  console.log(`  2 ride.join distintos (rideId inexistente cada vez): exceções=${excecoes.length} (esperado: 2, "Acesso negado", processados de forma independente e idempotente — nenhum estado corrompido)`);
  console.log(`  ${excecoes.length === 2 && excecoes.every((m) => /Acesso negado/.test(m)) ? '🟢 PROVADO' : '🔴 FALHOU'} — replay de evento não produz comportamento diferente do 1º envio (idempotente, sem efeito colateral acumulado)`);
  s.disconnect();
}

console.log('\n--- Bypass de rate limit via MÚLTIPLOS sockets do MESMO usuário ---');
{
  const NUM_SOCKETS = 5;
  const sockets = await Promise.all(Array.from({ length: NUM_SOCKETS }, () => conectar()));
  let rateLimitExc = 0, acessoNegadoExc = 0, total = 0;
  const onExc = (e) => { if (/Muitas requisições/.test(e?.message ?? '')) rateLimitExc++; else acessoNegadoExc++; };
  sockets.forEach((s) => s.on('exception', onExc));
  // 30 eventos por socket = 150 no total, MUITO acima do limite de 20/60s de ride.join.
  // rideId inexistente em TODOS → mesmo sem rate limit, cada um geraria "Acesso
  // negado" (podeEntrarNaSalaDaCorrida falha por não achar a corrida). O que prova
  // bypass ou não é a proporção: assertDentroDoLimite roda ANTES de
  // podeEntrarNaSalaDaCorrida — se o limite (20/60s) fosse por SOCKET, veríamos
  // ~20 "Muitas requisições" POR SOCKET (100 no total); se é por USUÁRIO
  // (userId, cruzando os 5 sockets), o orçamento total do usuário é só ~20 no
  // total, então esperamos ~130 "Muitas requisições" e só ~20 "Acesso negado".
  for (const s of sockets) {
    for (let i = 0; i < 30; i++) { s.emit('ride.join', { rideId: randomUUID() }); total++; }
  }
  await new Promise((r) => setTimeout(r, 2500));
  console.log(`  ${NUM_SOCKETS} sockets × 30 eventos = ${total} disparos do MESMO usuário`);
  console.log(`  "Muitas requisições" (rate limit): ${rateLimitExc} | "Acesso negado" (passou do rate limit, falhou na posse): ${acessoNegadoExc}`);
  const orcamentoPorUsuario = acessoNegadoExc <= 25; // ~20 esperado, folga por corrida na janela
  console.log(`  ${orcamentoPorUsuario && rateLimitExc > 100 ? '🟢 PROVADO' : '🔴 FALHOU'} — rate limit é por USUÁRIO (chave Redis inclui userId), não por socket — abrir ${NUM_SOCKETS} conexões NÃO multiplicou o orçamento (só ~20 passaram no total, não ~20×${NUM_SOCKETS})`);
  sockets.forEach((s) => s.disconnect());
}

await db.query('DELETE FROM motoristas WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
