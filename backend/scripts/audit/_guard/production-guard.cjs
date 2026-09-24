'use strict';
// ─────────────────────────────────────────────────────────────────────────────
//  Trava anti-produção dos scripts de auditoria/seed de fixture — lógica pura.
//
//  Os scripts em scripts/audit/** criam contas com senha de FIXTURE conhecida
//  (ex.: g3-master_admin@x.test / MASTER_ADMIN, senha versionada em
//  gate3-setup.ts), tenants sintéticos, carga e caos. Rodar qualquer um deles
//  contra produção plantaria um MASTER_ADMIN com senha pública.
//
//  Regra (fail-closed — na dúvida, recusa):
//    1. NODE_ENV/APP_ENV = production          → recusa
//    2. host de banco fora da lista local       → recusa
//    3. URL da API (API/API_URL/BASE_URL) fora da lista local → recusa
//    4. host listado em PRODUCTION_DB_HOSTS     → recusa (vence o allowlist)
//  O ambiente avaliado é o que o script realmente vai ver: process.env por
//  cima do .env (dotenv/ConfigModule não sobrescrevem o que já está setado).
//
//  Liberar um host não-local de propósito (ex.: staging descartável):
//    AUDIT_ALLOWED_HOSTS=staging-db.interno
// ─────────────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', 'postgres', 'pgbouncer', 'host.docker.internal'];
const DB_VARS = ['DATABASE_URL', 'DB_HOST', 'DB_MIGRATION_HOST', 'PGHOST'];
const API_VARS = ['API', 'API_URL', 'BASE_URL'];

function parseEnvFile(file) {
  let txt;
  try { txt = fs.readFileSync(file, 'utf8'); } catch { return {}; }
  const out = {};
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i <= 0) continue;
    const k = line.slice(0, i).replace(/^export\s+/, '').trim();
    const v = line.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!(k in out)) out[k] = v;
  }
  return out;
}

/** Ambiente efetivo: process.env vence; depois o .env do cwd; depois o backend/.env. */
function effectiveEnv(processEnv, envFiles) {
  const merged = {};
  for (const f of [...envFiles].reverse()) Object.assign(merged, parseEnvFile(f));
  for (const [k, v] of Object.entries(processEnv)) if (v !== undefined) merged[k] = v;
  return merged;
}

function hostOf(value) {
  if (!value) return null;
  const v = String(value).trim();
  if (!v) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) {
    try { return new URL(v).hostname.replace(/^\[|\]$/g, '').toLowerCase(); } catch { return v.toLowerCase(); }
  }
  // PGHOST pode ser um diretório de socket unix — é local por definição.
  if (v.startsWith('/')) return 'localhost';
  return v.toLowerCase();
}

function list(value) {
  return String(value || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

/**
 * Avalia o ambiente e devolve { ok, reasons[] }. Não tem efeito colateral —
 * quem aborta o processo é assert-not-production.cjs.
 */
function evaluate(env) {
  const reasons = [];
  for (const k of ['NODE_ENV', 'APP_ENV']) {
    if (String(env[k] || '').trim().toLowerCase() === 'production') reasons.push(`${k}=production`);
  }
  const allowed = new Set([...LOCAL_HOSTS, ...list(env.AUDIT_ALLOWED_HOSTS)]);
  const denied = new Set(list(env.PRODUCTION_DB_HOSTS));
  const check = (vars, what) => {
    for (const k of vars) {
      const h = hostOf(env[k]);
      if (!h) continue;
      if (denied.has(h)) reasons.push(`${k} aponta para host de produção listado em PRODUCTION_DB_HOSTS (${h})`);
      else if (!allowed.has(h)) reasons.push(`${k} aponta para ${what} não-local (${h}) — libere com AUDIT_ALLOWED_HOSTS se for descartável`);
    }
  };
  check(DB_VARS, 'banco');
  check(API_VARS, 'API');
  return { ok: reasons.length === 0, reasons };
}

function defaultEnvFiles() {
  const backendEnv = path.resolve(__dirname, '..', '..', '..', '.env');
  const cwdEnv = path.resolve(process.cwd(), '.env');
  return cwdEnv === backendEnv ? [cwdEnv] : [cwdEnv, backendEnv];
}

module.exports = { evaluate, effectiveEnv, hostOf, parseEnvFile, defaultEnvFiles, LOCAL_HOSTS };
