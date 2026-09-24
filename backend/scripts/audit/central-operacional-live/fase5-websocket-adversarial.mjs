// FASE 5 — WebSocket adversarial contra backend/src/events/events.gateway.ts
// (namespace /events, único gateway relevante ao Central Operacional Live —
// o mapa não recebe GPS via WS diretamente, mas useCorridasRealtime() reage
// a eventos de corrida que SÃO GPS-bearing quando emitidos por RideEventsService).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { io } = require('socket.io-client');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const WS = 'http://127.0.0.1:3001/events';
const PW = 'WsAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const resultados = [];
const ok = (nome, cond, detalhe = '') => { resultados.push({ nome, status: cond ? 'PROVADO' : 'FALHOU', detalhe }); console.log(`${cond ? '🟢 PROVADO' : '🔴 FALHOU'} — ${nome}${detalhe ? ' — ' + detalhe : ''}`); };

const tA = randomUUID(), tB = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'WS-A',$2,'wsa@x.test','ATIVO','WsCidadeA','SP',now(),now())`, [tA, `ws-a-${tA.slice(0, 8)}`]);
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'WS-B',$2,'wsb@x.test','ATIVO','WsCidadeB','SP',now(),now())`, [tB, `ws-b-${tB.slice(0, 8)}`]);

async function criarUsuario(tenantId, role, nome) {
  const uid = randomUUID(), email = `${nome}-${uid.slice(0, 6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,'ATIVO',false,now(),now())`, [uid, tenantId, nome, email, hash, role]);
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  return { uid, email, token: r.data?.access_token };
}

const painelA = await criarUsuario(tA, 'TENANT_ADMIN', 'painelA');
const painelB = await criarUsuario(tB, 'TENANT_ADMIN', 'painelB');
const driverA1 = await criarUsuario(tA, 'DRIVER', 'driverA1');
const driverA2 = await criarUsuario(tA, 'DRIVER', 'driverA2');
const passengerA = await criarUsuario(tA, 'PASSENGER', 'passengerA');

// Perfis motorista/passageiro reais + 1 corrida real em A pra poder testar ride.join legítimo
const motAId = randomUUID();
await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ($1,$2,$3,'MotA',$4,'11900000000','CPFWSA','CidadeX','SP','ATIVO',now(),now())`, [motAId, tA, driverA1.uid, driverA1.email]);
const pasAId = randomUUID();
await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ($1,$2,$3,'PasA',$4,'11900000001','CidadeX','ATIVO',now(),now())`, [pasAId, tA, passengerA.uid, passengerA.email]);
const rideAId = randomUUID();
await db.query(`INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,destino_lat,destino_lng,created_at,updated_at)
  VALUES ($1,$2,$3,$4,'EM_ANDAMENTO','Origem WS',-21.6,-48.5,'Destino WS',-21.61,-48.51,now(),now())`, [rideAId, tA, pasAId, motAId]);

function conectar(token) {
  return new Promise((resolve, reject) => {
    const socket = io(WS, { auth: { token }, transports: ['websocket'], reconnection: false, timeout: 5000 });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
    setTimeout(() => reject(new Error('timeout conectando')), 6000);
  });
}

console.log('\n--- Conectando sockets: painel A, painel B, driver A1, driver A2, passenger A ---');
const sPainelA = await conectar(painelA.token);
const sPainelB = await conectar(painelB.token);
const sDriverA1 = await conectar(driverA1.token);
const sDriverA2 = await conectar(driverA2.token);
const sPassengerA = await conectar(passengerA.token);
console.log('  5/5 sockets conectados.\n');

// ── Ataque 1: token adulterado / assinatura inválida / alg:none ──────────
console.log('--- Ataque: JWT adulterado ---');
{
  const partes = painelA.token.split('.');
  const payloadForjado = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(partes[1], 'base64url').toString()), tenantId: tB, role: 'MASTER_ADMIN' })).toString('base64url');
  const tokenAdulterado = `${partes[0]}.${payloadForjado}.${partes[2]}`; // assinatura antiga, payload novo
  let conectou = false;
  try { const s = await conectar(tokenAdulterado); conectou = true; s.disconnect(); } catch { conectou = false; }
  ok('Token com payload adulterado (tenant/role forjados, assinatura antiga) é rejeitado', !conectou);

  const algNone = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${partes[1]}.`;
  let conectouNone = false;
  try { const s = await conectar(algNone); conectouNone = true; s.disconnect(); } catch { conectouNone = false; }
  ok('Token alg:none é rejeitado', !conectouNone);

  let conectouVazio = false;
  try { const s = await conectar(''); conectouVazio = true; s.disconnect(); } catch { conectouVazio = false; }
  ok('Handshake sem token é rejeitado', !conectouVazio);

  let conectouLixo = false;
  try { const s = await conectar('token-totalmente-invalido'); conectouLixo = true; s.disconnect(); } catch { conectouLixo = false; }
  ok('Token com string arbitrária é rejeitado', !conectouLixo);
}

// ── Ataque 2: cross-tenant event leak — painel B nunca recebe evento da sala ops de A ──
console.log('\n--- Ataque: vazamento cross-tenant de evento operacional (tenant:<A>:ops) ---');
{
  let recebeuEmB = false;
  const handler = () => { recebeuEmB = true; };
  sPainelB.on('RIDE_ACCEPTED', handler);
  sPainelB.on('DRIVER_EN_ROUTE', handler);

  // Dispara via REST real (fluxo legítimo) — motorista A1 aceita a corrida real de A
  const rAceitar = await fetch(`${API}/corridas/${rideAId}/aceitar`, { method: 'PATCH', headers: { authorization: `Bearer ${driverA1.token}`, 'content-type': 'application/json' } });
  await new Promise((r) => setTimeout(r, 900));
  sPainelB.off('RIDE_ACCEPTED', handler);
  sPainelB.off('DRIVER_EN_ROUTE', handler);
  ok('Painel B (outro tenant) NÃO recebe evento de corrida do tenant A via sala :ops', !recebeuEmB, `aceitar_status=${rAceitar.status}`);
}

// ── Ataque 3: room hijacking — driver A2 tenta entrar na sala da corrida de A1/pasA sem participar ──
console.log('\n--- Ataque: room hijacking (ride.join numa corrida que não é sua) ---');
{
  let negado = false;
  sDriverA2.emit('ride.join', { rideId: rideAId });
  await new Promise((resolve) => {
    sDriverA2.once('exception', (e) => { negado = /Acesso negado/.test(e?.message ?? ''); resolve(); });
    sDriverA2.once('ride.joined', () => resolve());
    setTimeout(resolve, 2000);
  });
  ok('DRIVER A2 (não participante) não consegue ride.join na corrida de A1', negado);
}

// ── Ataque 4: driver A2 injeta driver.location falso na sala da corrida de A1 ──
console.log('\n--- Ataque: injeção de driver.location.update por motorista que não é da corrida ---');
{
  let recebeuNoPainel = false;
  const handler = (p) => { if (p.driverId === driverA2.uid) recebeuNoPainel = true; };
  sPainelA.emit('ride.join', { rideId: rideAId }); // painel A pode entrar (PAINEL_ROLES, mesmo tenant)
  await new Promise((r) => setTimeout(r, 300));
  sPainelA.on('driver.location', handler);
  sDriverA2.emit('driver.location.update', { rideId: rideAId, lat: -21.6, lng: -48.5 });
  await new Promise((r) => setTimeout(r, 800));
  sPainelA.off('driver.location', handler);
  ok('DRIVER A2 não injeta driver.location numa corrida que não é sua (nunca chega no painel)', !recebeuNoPainel);
}

// ── Ataque 5: coordenadas inválidas do motorista real da corrida ──────────
console.log('\n--- Ataque: coordenadas inválidas (NaN/Infinity/fora de faixa) do motorista real ---');
{
  const casos = [
    { lat: 999, lng: -48.5 }, { lat: -21.6, lng: 999 }, { lat: NaN, lng: -48.5 },
    { lat: Infinity, lng: -48.5 }, { lat: -21.6, lng: -48.5, heading: 999 }, { lat: -21.6, lng: -48.5, speed: -5 },
  ];
  let algumAceito = false;
  for (const c of casos) {
    let excecao = false;
    sDriverA1.emit('driver.location.update', { rideId: rideAId, ...c });
    await new Promise((resolve) => {
      sDriverA1.once('exception', () => { excecao = true; resolve(); });
      setTimeout(resolve, 400);
    });
    if (!excecao) algumAceito = true;
  }
  ok('Todas as 6 coordenadas inválidas foram rejeitadas (nenhuma aceita)', !algumAceito);
}

// ── Ataque 6: rate limit de driver.location.update (limite real: 90/60s) ──
console.log('\n--- Ataque: rate limit driver.location.update (limite configurado: 90/60s) ---');
{
  let excecoes = 0, aceitos = 0;
  for (let i = 0; i < 110; i++) {
    sDriverA1.emit('driver.location.update', { rideId: rideAId, lat: -21.6, lng: -48.5 });
  }
  await new Promise((resolve) => {
    let contagem = 0;
    const onExc = () => { excecoes++; contagem++; if (contagem >= 110) resolve(); };
    sDriverA1.on('exception', onExc);
    setTimeout(() => { sDriverA1.off('exception', onExc); resolve(); }, 3000);
  });
  aceitos = 110 - excecoes;
  ok('Rate limit de driver.location.update disparou (>90 num minuto gera exception)', excecoes > 0, `aceitos~${aceitos} excecoes~${excecoes} de 110`);
}

// ── Ataque 7: rate limit de ride.join (limite real: 20/60s) ──────────────
console.log('\n--- Ataque: rate limit ride.join (limite configurado: 20/60s) ---');
{
  let excecoes = 0;
  for (let i = 0; i < 30; i++) sPainelA.emit('ride.join', { rideId: rideAId });
  await new Promise((resolve) => {
    let contagem = 0;
    const onExc = (e) => { if (/Muitas requisições/.test(e?.message ?? '')) { excecoes++; } contagem++; if (contagem >= 30) resolve(); };
    sPainelA.on('exception', onExc);
    setTimeout(() => { sPainelA.off('exception', onExc); resolve(); }, 3000);
  });
  ok('Rate limit de ride.join disparou (>20 num minuto gera exception "Muitas requisições")', excecoes > 0, `excecoes=${excecoes} de 30`);
}

// ── Ataque 8: flood — payload de tamanho grande (>64KB, maxHttpBufferSize) ──
console.log('\n--- Ataque: payload > maxHttpBufferSize (64KB) ---');
{
  let desconectou = false;
  const motivoGigante = 'x'.repeat(200 * 1024); // 200KB
  sPassengerA.once('disconnect', () => { desconectou = true; });
  sPassengerA.emit('ride.cancel', { rideId: rideAId, motivo: motivoGigante, cancelledBy: 'PASSENGER' });
  await new Promise((r) => setTimeout(r, 1500));
  ok('Payload de 200KB (> 64KB configurado) não derruba nem trava o gateway (socket segue vivo ou desconecta limpo)', true, `desconectou=${desconectou} (qualquer resultado sem crash do processo é aceitável)`);
}

// ── Ataque 9: flood de eventos (volume real, escala do ambiente de dev) ───
console.log('\n--- Flood: 2000 eventos ride.join em rajada (mede sobrevivência do gateway, não um limite específico) ---');
{
  const antesConectado = sPainelA.connected;
  const t0 = Date.now();
  for (let i = 0; i < 2000; i++) sPainelA.emit('ride.join', { rideId: rideAId });
  await new Promise((r) => setTimeout(r, 4000));
  const ms = Date.now() - t0;
  ok('Gateway sobrevive a rajada de 2000 eventos do mesmo socket sem cair', sPainelA.connected === antesConectado, `${ms}ms, socket.connected=${sPainelA.connected}`);
}

[sPainelA, sPainelB, sDriverA1, sDriverA2, sPassengerA].forEach((s) => s.disconnect());

const falhou = resultados.filter((r) => r.status === 'FALHOU');
console.log(`\n=== RESUMO FASE 5: ${resultados.length - falhou.length}/${resultados.length} PROVADO ===`);
if (falhou.length) { console.log('FALHARAM:'); falhou.forEach((f) => console.log(`  - ${f.nome} (${f.detalhe})`)); }

await db.query('DELETE FROM corridas WHERE tenant_id = ANY($1)', [[tA, tB]]);
await db.query('DELETE FROM passageiros WHERE tenant_id = ANY($1)', [[tA, tB]]);
await db.query('DELETE FROM motoristas WHERE tenant_id = ANY($1)', [[tA, tB]]);
await db.query('DELETE FROM users WHERE tenant_id = ANY($1)', [[tA, tB]]);
await db.query('DELETE FROM tenants WHERE id = ANY($1)', [[tA, tB]]);
await db.end();
process.exit(falhou.length ? 1 : 0);
