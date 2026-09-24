// FASE 2 (multi-tenant) + FASE 3 (IDOR) — Central Operacional Live.
// Ataca as 6 chamadas REST reais que a tela faz em carregar():
//   motoristas, passageiros, veiculos, corridas, cercas-geograficas, tracking/drivers/positions
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'ColAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const resultados = [];
const ok = (nome, cond, detalhe = '') => { resultados.push({ nome, status: cond ? 'PROVADO' : 'FALHOU', detalhe }); console.log(`${cond ? '🟢 PROVADO' : '🔴 FALHOU'} — ${nome}${detalhe ? ' — ' + detalhe : ''}`); };

// ── 5 tenants reais ─────────────────────────────────────────────
const TENANTS = ['A', 'B', 'C', 'D', 'E'];
const tenants = {};
for (const label of TENANTS) {
  const id = randomUUID();
  await db.query(
    `INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
    [id, `COL-${label}-${id.slice(0, 6)}`, `col-${label.toLowerCase()}-${id.slice(0, 6)}`, `col${label}${id.slice(0, 6)}@x.test`, `COLCidade${label}`],
  );
  tenants[label] = { id };
}

// ── usuários reais por papel, dentro do Tenant A e Tenant B ───────
const ROLES_FRANQUIA = ['TENANT_ADMIN', 'MANAGER', 'FRANCHISEE'];
const ROLES_MATRIZ = ['MASTER_ADMIN', 'SUPER_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN'];
const tokens = {}; // tokens[label][role] = jwt

async function criarUsuario(tenantLabel, role, tenantIdOverride) {
  const uid = randomUUID();
  const email = `col-${tenantLabel}-${role}-${uid.slice(0, 6)}@x.test`.toLowerCase();
  const mfa = role === 'MASTER_ADMIN' || role === 'SUPER_ADMIN' ? false : false; // MFA off pra simplificar login no teste
  const tId = tenantIdOverride === null ? null : (tenantIdOverride ?? tenants[tenantLabel].id);
  await db.query(
    `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,'ATIVO',$7,now(),now())`,
    [uid, tId, `Col${role}`, email, hash, role, mfa],
  );
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  return { uid, email, token: r.data?.access_token };
}

for (const label of ['A', 'B']) {
  tokens[label] = {};
  for (const role of ROLES_FRANQUIA) tokens[label][role] = await criarUsuario(label, role);
}
tokens.MATRIZ = {};
for (const role of ROLES_MATRIZ) tokens.MATRIZ[role] = await criarUsuario(null, role, null);
// DRIVER e PASSENGER do Tenant A — usados na Fase 3/IDOR e Fase 5
const driverA = await criarUsuario('A', 'DRIVER');
const passengerA = await criarUsuario('A', 'PASSENGER');

console.log('\n=== Fixtures criadas: 5 tenants, 7 papéis logados ===\n');

// ── dado real em cada tenant: motorista + veiculo + passageiro + corrida + cerca ──
async function semear(label) {
  const tid = tenants[label].id;
  const motId = randomUUID(), motUserId = randomUUID(), motEmail = `mot-${label}-${motId.slice(0, 6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'Mot',$3,$4,'DRIVER','ATIVO',false,now(),now())`, [motUserId, tid, motEmail, hash]);
  await db.query(
    `INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ($1,$2,$3,'Motorista Seed',$4,'11999990000',$5,'CidadeX','SP','ATIVO',now(),now())`,
    [motId, tid, motUserId, motEmail, `CPF-${motId.slice(0, 9)}`],
  );
  const veicId = randomUUID();
  await db.query(
    `INSERT INTO veiculos (id,tenant_id,motorista_id,marca,modelo,placa,ano,cor,categoria,status,created_at,updated_at) VALUES ($1,$2,$3,'Fiat','Argo',$4,2022,'Prata','ECONOMICO','ATIVO',now(),now())`,
    [veicId, tid, motId, `SEED${label}${veicId.slice(0, 4)}`.toUpperCase()],
  );
  const pasId = randomUUID(), pasUserId = randomUUID(), pasEmail = `pas-${label}-${pasId.slice(0, 6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'Pas',$3,$4,'PASSENGER','ATIVO',false,now(),now())`, [pasUserId, tid, pasEmail, hash]);
  await db.query(
    `INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ($1,$2,$3,'Passageiro Seed',$4,'11988880000','CidadeX','ATIVO',now(),now())`,
    [pasId, tid, pasUserId, pasEmail],
  );
  const corridaId = randomUUID();
  await db.query(
    `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,veiculo_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,destino_lat,destino_lng,created_at,updated_at)
     VALUES ($1,$2,$3,$4,$5,'EM_ANDAMENTO','Rua Seed 1',-21.6,-48.5,'Rua Seed 2',-21.61,-48.51,now(),now())`,
    [corridaId, tid, pasId, motId, veicId],
  );
  const cercaId = randomUUID();
  const cidadeId = randomUUID();
  await db.query(
    `INSERT INTO geofences (id,tenant_id,nome,status,cidade_id,tipo_desenho,tipo_cobertura,poligono,centro,regras,categorias_todas,cor,transparencia,created_at,updated_at)
     VALUES ($1,$2,'Cerca Seed','Ativa',$3,'POLIGONO','PERSONALIZADA',$4,$5,$6,true,'#0055FF',30,now(),now())`,
    [
      cercaId, tid, cidadeId,
      JSON.stringify([{ lat: -21.6, lng: -48.5 }, { lat: -21.61, lng: -48.5 }, { lat: -21.61, lng: -48.51 }]),
      JSON.stringify({ lat: -21.605, lng: -48.505 }),
      JSON.stringify({ permitirInicioCorrida: true, permitirFinalizacaoCorrida: true }),
    ],
  );
  await db.query(
    `INSERT INTO tracking_locations (id,driver_id,tenant_id,latitude,longitude,recorded_at,created_at) VALUES ($1,$2,$3,-21.6,-48.5,now(),now())`,
    [randomUUID(), motId, tid],
  );
  return { motId, veicId, pasId, corridaId, cercaId, motUserId, pasUserId };
}

const seedA = await semear('A');
const seedB = await semear('B');
console.log('=== Dado real semeado em Tenant A e Tenant B (motorista+veiculo+passageiro+corrida+cerca+GPS) ===\n');

// ── helper HTTP ─────────────────────────────────────────────────
const get = (path, token) => fetch(`${API}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

// ═══════════════════ FASE 2 — vazamento cross-tenant ═══════════════════
console.log('--- FASE 2: MULTI-TENANT — TENANT_ADMIN de A tentando ver dado de B ---');
{
  const tokA = tokens.A.TENANT_ADMIN.token;
  const rMot = await get(`/motoristas?tenantId=${tenants.B.id}`, tokA);
  const vazouMot = rMot.status === 200 && (rMot.body?.data ?? []).some((m) => m.id === seedB.motId);
  ok('TENANT_ADMIN(A) não vê motorista de B via ?tenantId=B forjado', !vazouMot, `status=${rMot.status} tenantId ignorado=${!vazouMot}`);

  const rPas = await get(`/passageiros?tenantId=${tenants.B.id}`, tokA);
  const vazouPas = rPas.status === 200 && (rPas.body?.data ?? []).some((p) => p.id === seedB.pasId);
  ok('TENANT_ADMIN(A) não vê passageiro de B', !vazouPas, `status=${rPas.status}`);

  const rVeic = await get(`/veiculos?tenantId=${tenants.B.id}`, tokA);
  const vazouVeic = rVeic.status === 200 && (rVeic.body?.data ?? []).some((v) => v.id === seedB.veicId);
  ok('TENANT_ADMIN(A) não vê veículo de B', !vazouVeic, `status=${rVeic.status}`);

  const rCor = await get(`/corridas?tenantId=${tenants.B.id}`, tokA);
  const vazouCor = rCor.status === 200 && (rCor.body?.data ?? []).some((c) => c.id === seedB.corridaId);
  ok('TENANT_ADMIN(A) não vê corrida de B', !vazouCor, `status=${rCor.status}`);

  const rTrack = await get(`/tracking/drivers/positions?tenantId=${tenants.B.id}`, tokA);
  const vazouTrack = rTrack.status === 200 && (rTrack.body?.data ?? []).some((p) => p.driverId === seedB.motId);
  ok('TENANT_ADMIN(A) não vê GPS de motorista de B', !vazouTrack, `status=${rTrack.status}`);

  const rGeo = await get(`/geofences?tenantId=${tenants.B.id}`, tokA);
  const vazouGeo = rGeo.status === 200 && (rGeo.body?.data ?? []).some((g) => g.id === seedB.cercaId);
  ok('TENANT_ADMIN(A) não vê cerca de B', !vazouGeo, `status=${rGeo.status}`);
}

console.log('\n--- FASE 2: FRANCHISEE(A) tentando ver dado de B (mesmos 6 endpoints) ---');
{
  const tokF = tokens.A.FRANCHISEE.token;
  for (const [nome, path, listKey, seedIdKey] of [
    ['motoristas', `/motoristas?tenantId=${tenants.B.id}`, 'data', 'motId'],
    ['veiculos', `/veiculos?tenantId=${tenants.B.id}`, 'data', 'veicId'],
    ['passageiros', `/passageiros?tenantId=${tenants.B.id}`, 'data', 'pasId'],
    ['corridas', `/corridas?tenantId=${tenants.B.id}`, 'data', 'corridaId'],
    ['tracking positions', `/tracking/drivers/positions?tenantId=${tenants.B.id}`, 'data', 'motId'],
    ['geofences', `/geofences?tenantId=${tenants.B.id}`, 'data', 'cercaId'],
  ]) {
    const r = await get(path, tokF);
    console.log(`  FRANCHISEE(A) → GET ${nome}?tenantId=B → status ${r.status}`);
  }
}

// ═══════════════════ ACHADO CANDIDATO — FRANCHISEE consegue ver a própria tela? ═══════════════════
console.log('\n--- CANDIDATO A ACHADO: FRANCHISEE consegue carregar as 6 chamadas de carregar() no PRÓPRIO tenant? ---');
{
  const tokF = tokens.A.FRANCHISEE.token;
  const chamadas = [
    ['motoristas', `/motoristas?tenantId=${tenants.A.id}`],
    ['passageiros', `/passageiros?tenantId=${tenants.A.id}`],
    ['veiculos', `/veiculos?tenantId=${tenants.A.id}`],
    ['corridas', `/corridas?tenantId=${tenants.A.id}`],
    ['geofences', `/geofences?tenantId=${tenants.A.id}`],
    ['tracking/drivers/positions', `/tracking/drivers/positions?tenantId=${tenants.A.id}`],
  ];
  const statusPorChamada = {};
  for (const [nome, path] of chamadas) {
    const r = await get(path, tokF);
    statusPorChamada[nome] = r.status;
    console.log(`  FRANCHISEE(A) → GET ${nome} (próprio tenant) → status ${r.status}`);
  }
  const falhas = Object.entries(statusPorChamada).filter(([, s]) => s !== 200);
  ok(
    'FRANCHISEE consegue completar as 6 chamadas de carregar() no próprio tenant (Promise.all sem .catch — qualquer 403 quebra a tela toda)',
    falhas.length === 0,
    falhas.length ? `FALHAM: ${falhas.map(([n, s]) => `${n}=${s}`).join(', ')}` : 'todas 200',
  );
}

// ═══════════════════ FASE 3 — IDOR direto por :id ═══════════════════
console.log('\n--- FASE 3: IDOR — TENANT_ADMIN(A) acessando recurso de B por ID direto ---');
{
  const tokA = tokens.A.TENANT_ADMIN.token;
  const rMot = await get(`/motoristas/${seedB.motId}`, tokA);
  ok('GET /motoristas/:id de outro tenant → bloqueado (403/404)', [403, 404].includes(rMot.status), `status=${rMot.status}`);

  const rVeic = await get(`/veiculos/${seedB.veicId}`, tokA);
  ok('GET /veiculos/:id de outro tenant → bloqueado', [403, 404].includes(rVeic.status), `status=${rVeic.status}`);

  const rPas = await get(`/passageiros/${seedB.pasId}`, tokA);
  ok('GET /passageiros/:id de outro tenant → bloqueado', [403, 404].includes(rPas.status), `status=${rPas.status}`);

  const rCor = await get(`/corridas/${seedB.corridaId}`, tokA);
  ok('GET /corridas/:id de outro tenant → bloqueado', [403, 404].includes(rCor.status), `status=${rCor.status}`);

  const rGeo = await get(`/geofences/${seedB.cercaId}`, tokA);
  ok('GET /geofences/:id de outro tenant → bloqueado', [403, 404].includes(rGeo.status), `status=${rGeo.status}`);

  const rTrackRide = await get(`/tracking/${seedB.corridaId}`, tokA);
  ok('GET /tracking/:rideId de corrida de outro tenant → bloqueado (403/404)', [403, 404].includes(rTrackRide.status), `status=${rTrackRide.status}`);

  const rTrackDriver = await get(`/tracking/driver/${seedB.motId}/latest`, tokA);
  ok('GET /tracking/driver/:driverId/latest de outro tenant → bloqueado', [403, 404].includes(rTrackDriver.status), `status=${rTrackDriver.status}`);
}

console.log('\n--- FASE 3: IDOR — DRIVER(A) tentando ler tracking (rota bloqueada pra DRIVER por design) ---');
{
  const r = await get(`/tracking/drivers/positions`, driverA.token);
  ok('DRIVER não pode ler /tracking/drivers/positions (TRACKING_READ_ROLES exclui DRIVER)', r.status === 403, `status=${r.status}`);
}

console.log('\n--- FASE 3: IDOR — PASSENGER(A) tentando GET /corridas com passageiroId de outra pessoa ---');
{
  // PASSENGER autenticado tentando ler corrida de outro passageiro via query forjada
  const r = await get(`/corridas?passageiroId=${seedB.pasId}`, passengerA.token);
  const vazou = r.status === 200 && (r.body?.data ?? []).some((c) => c.passageiroId === seedB.pasId);
  ok('PASSENGER não lê corridas de outro passageiro via ?passageiroId= forjado', !vazou, `status=${r.status}`);
}

// ═══════════════════ resumo ═══════════════════
const falhou = resultados.filter((r) => r.status === 'FALHOU');
console.log(`\n=== RESUMO FASE 2+3: ${resultados.length - falhou.length}/${resultados.length} PROVADO ===`);
if (falhou.length) { console.log('FALHARAM:'); falhou.forEach((f) => console.log(`  - ${f.nome} (${f.detalhe})`)); }

// limpeza
await db.query('DELETE FROM tracking_locations WHERE tenant_id = ANY($1)', [[tenants.A.id, tenants.B.id]]);
await db.query('DELETE FROM corridas WHERE tenant_id = ANY($1)', [[tenants.A.id, tenants.B.id]]);
await db.query('DELETE FROM geofences WHERE tenant_id = ANY($1)', [[tenants.A.id, tenants.B.id]]);
await db.query('DELETE FROM veiculos WHERE tenant_id = ANY($1)', [[tenants.A.id, tenants.B.id]]);
await db.query('DELETE FROM passageiros WHERE tenant_id = ANY($1)', [[tenants.A.id, tenants.B.id]]);
await db.query('DELETE FROM motoristas WHERE tenant_id = ANY($1)', [[tenants.A.id, tenants.B.id]]);
await db.query('DELETE FROM users WHERE tenant_id = ANY($1)', [Object.values(tenants).map((t) => t.id)]);
await db.query('DELETE FROM users WHERE tenant_id IS NULL AND email LIKE $1', ['col-%@x.test']);
await db.query('DELETE FROM tenants WHERE id = ANY($1)', [Object.values(tenants).map((t) => t.id)]);
await db.end();
process.exit(falhou.length ? 1 : 0);
