// Gate Final Enterprise Gold — Central de Suporte
// Cria 5 tenants reais (A-E) + todos os papéis relevantes (MASTER_ADMIN,
// SUPER_ADMIN, SUPPORT_ADMIN, AUDITOR_ADMIN globais; TENANT_ADMIN, MANAGER,
// FRANCHISEE por tenant; 1 DRIVER e 1 PASSENGER reais por tenant, vinculados
// a User via userId) e salva tudo (ids + tokens) num fixture JSON reutilizado
// por todos os scripts de fase deste gate.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const speakeasy = require('speakeasy');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');
const fs = await import('node:fs');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'GateFinal!2026';

const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

// MASTER_ADMIN/SUPER_ADMIN/SUPPORT_ADMIN/AUDITOR_ADMIN exigem MFA obrigatório
// (mfa.service.ts MFA_REQUIRED_ROLES) — login devolve mfaSetupRequired+tempToken
// em vez de access_token. Completa o setup real (mesmo fluxo do app) usando
// speakeasy pra gerar um código TOTP válido, em vez de burlar a regra.
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Achado real (não é bug — é a proteção de rate-limit de login já certificada
// em outro gate funcionando corretamente): POST /auth/login é 20/60s e
// /auth/mfa/setup-token|verify-setup-token são 5/60s POR IP. Um script que
// loga dezenas de usuários em rajada trava na própria defesa da plataforma —
// preciso espaçar as chamadas, não contornar o throttle.
async function login(email) {
  await sleep(3500); // respeita 20/60s em /auth/login
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
  if (r.data?.access_token) return r.data.access_token;
  if (r.data?.mfaSetupRequired) {
    await sleep(13000); // respeita 5/60s em /auth/mfa/*
    const start = await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: r.data.tempToken }) }).then((r) => r.json());
    const secret = start.data.secret;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    await sleep(13000);
    const done = await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: r.data.tempToken, code }) }).then((r) => r.json());
    if (!done.data?.access_token) console.error(`  MFA setup falhou pra ${email}:`, JSON.stringify(done));
    return done.data?.access_token;
  }
  console.error(`  login inesperado pra ${email}:`, JSON.stringify(r));
  return undefined;
}

async function makeUser(tenantId, role, labelPrefix) {
  const uid = randomUUID();
  const email = `gf-${labelPrefix}-${uid.slice(0, 8)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,'ATIVO',false,now(),now())`,
    [uid, tenantId, `GF ${role}`, email, hash, role]);
  const token = await login(email);
  return { id: uid, email, role, tenantId, token };
}

const fixture = { tenants: [], globals: [], createdAt: new Date().toISOString() };

// 5 tenants reais A-E
const LETRAS = ['A', 'B', 'C', 'D', 'E'];
for (const letra of LETRAS) {
  const tid = randomUUID();
  await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
    [tid, `GF-${letra}-${tid.slice(0, 6)}`, `gf-${letra}-${tid.slice(0, 6)}`, `${tid.slice(0, 6)}@x.test`, `GFCidade-${letra}-${tid.slice(0, 6)}`]);

  const tenantAdmin = await makeUser(tid, 'TENANT_ADMIN', `ta-${letra}`);
  const manager = await makeUser(tid, 'MANAGER', `mg-${letra}`);
  const franchisee = await makeUser(tid, 'FRANCHISEE', `fr-${letra}`);

  // DRIVER real (Motorista + User vinculados por userId)
  const driverUserId = randomUUID();
  const driverEmail = `gf-driver-${letra}-${driverUserId.slice(0, 6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'GF Driver',$3,$4,'DRIVER','ATIVO',false,now(),now())`,
    [driverUserId, tid, driverEmail, hash]);
  const motoristaId = randomUUID();
  await db.query(`INSERT INTO motoristas (id, tenant_id, user_id, name, email, cpf, status, created_at, updated_at) VALUES ($1,$2,$3,'GF Motorista',$4,$5,'ATIVO',now(),now())`,
    [motoristaId, tid, driverUserId, `motorista-${motoristaId.slice(0, 6)}@x.test`, motoristaId.replace(/-/g, '').slice(0, 11)]);
  const driverToken = await login(driverEmail);

  // PASSENGER real (Passageiro + User vinculados por userId)
  const passUserId = randomUUID();
  const passEmail = `gf-pass-${letra}-${passUserId.slice(0, 6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'GF Passenger',$3,$4,'PASSENGER','ATIVO',false,now(),now())`,
    [passUserId, tid, passEmail, hash]);
  const passageiroId = randomUUID();
  await db.query(`INSERT INTO passageiros (id, tenant_id, user_id, name, email, status, created_at, updated_at) VALUES ($1,$2,$3,'GF Passageiro',$4,'ATIVO',now(),now())`,
    [passageiroId, tid, passUserId, `passageiro-${passageiroId.slice(0, 6)}@x.test`]);
  const passToken = await login(passEmail);

  // funcionário RH real (ativo) para testes de Equipes
  const empId = randomUUID();
  await db.query(`INSERT INTO hr_employees (id, tenant_id, nome, cpf, email, matricula, data_admissao, status, created_at, updated_at) VALUES ($1,$2,'GF Func',$3,$4,$5,now(),'ATIVO',now(),now())`,
    [empId, tid, empId.replace(/-/g, '').slice(0, 11), `func-${empId.slice(0, 6)}@x.test`, `MAT-${empId.slice(0, 6)}`]);

  fixture.tenants.push({
    letra, tid,
    tenantAdmin, manager, franchisee,
    driver: { id: motoristaId, userId: driverUserId, email: driverEmail, token: driverToken },
    passenger: { id: passageiroId, userId: passUserId, email: passEmail, token: passToken },
    funcionarioId: empId,
  });
  console.log(`Tenant ${letra}: ${tid} — OK`);
}

// Papéis globais (Matriz)
for (const role of ['MASTER_ADMIN', 'SUPER_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN']) {
  const uid = randomUUID();
  const email = `gf-global-${role.toLowerCase()}-${uid.slice(0, 6)}@x.test`;
  await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,NULL,$2,$3,$4,$5,'ATIVO',false,now(),now())`,
    [uid, `GF ${role}`, email, hash, role]);
  const token = await login(email);
  fixture.globals.push({ id: uid, email, role, token });
  console.log(`Global ${role}: ${token ? 'OK' : 'FALHOU — sem token'}`);
}

fs.writeFileSync(new URL('./fixture.json', import.meta.url), JSON.stringify(fixture, null, 2));
console.log('\nFixture salva em fixture.json');
await db.end();
