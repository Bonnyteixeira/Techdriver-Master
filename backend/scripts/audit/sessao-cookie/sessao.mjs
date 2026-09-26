import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  Sessão do painel em cookie HttpOnly + CSP — prova pela stack real
//  (nginx :3000 → backend; Caddy :443 para os cabeçalhos de CSP).
//
//  Uso (backend/): PGPASSWORD=<DB_PASSWORD> node scripts/audit/sessao-cookie/sessao.mjs
// ─────────────────────────────────────────────────────────────────────────────
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizBackend = path.resolve(aqui, '../../..');
const req = createRequire(path.join(raizBackend, 'package.json'));
const reqFront = createRequire(path.join(raizBackend, '..', 'package.json'));
const argon2 = req('argon2');
const speakeasy = req('speakeasy');
const { Client } = req('pg');
const { io } = reqFront('socket.io-client');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const API = `${BASE}/api/v1`;
const EDGE = process.env.EDGE || 'https://localhost';
const SENHA = 'SessaoCookie!2026';
const MODO = { 'x-auth-mode': 'cookie' };

const resultados = [];
const ok = (teste, cond, detalhe) => {
  resultados.push({ teste, ok: !!cond, detalhe });
  console.log(`${cond ? '✅' : '❌'} ${teste}${detalhe !== undefined ? ` — ${typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe)}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cookiesDe(res) {
  const out = {};
  for (const linha of res.headers.getSetCookie?.() ?? []) {
    const [par, ...attrs] = linha.split(';').map((s) => s.trim());
    const i = par.indexOf('=');
    const nome = par.slice(0, i);
    out[nome] = { valor: par.slice(i + 1), attrs: attrs.map((a) => a.toLowerCase()) };
  }
  return out;
}
const jar = (c) => Object.entries(c).filter(([, v]) => v.valor).map(([k, v]) => `${k}=${v.valor}`).join('; ');

async function fixtures() {
  const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
  await db.connect();
  const [{ id: tenantId }] = (await db.query(`SELECT id FROM tenants WHERE status = 'ATIVO' ORDER BY created_at LIMIT 1`)).rows;
  const hash = await argon2.hash(SENHA, { type: argon2.argon2id });
  const mfaSecret = speakeasy.generateSecret({ length: 20 }).base32;
  const up = (email, role, tenant, mfa) => db.query(
    `INSERT INTO users (tenant_id, name, email, password_hash, role, status, mfa_enabled, mfa_secret)
     VALUES ($1, $2, $3, $4, $5, 'ATIVO', $6, $7)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, status = 'ATIVO', deleted_at = NULL,
       mfa_enabled = EXCLUDED.mfa_enabled, mfa_secret = EXCLUDED.mfa_secret, refresh_token = NULL`,
    [tenant, `Fixture sessão ${role}`, email, hash, role, !!mfa, mfa ?? null]);
  await up('sessao-painel@teste.invalid', 'TENANT_ADMIN', tenantId, null);
  await up('sessao-master@teste.invalid', 'MASTER_ADMIN', null, mfaSecret);
  await db.end();
  return { mfaSecret };
}

const post = (url, { headers = {}, body, cookie } = {}) => fetch(url, {
  method: 'POST', redirect: 'manual',
  headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const get = (url, { headers = {}, cookie } = {}) => fetch(url, { headers: { ...(cookie ? { cookie } : {}), ...headers } });

function conectar(namespace, cookie) {
  return new Promise((resolve) => {
    const s = io(`${BASE}${namespace}`, { transports: ['websocket'], extraHeaders: cookie ? { cookie } : {}, reconnection: false, timeout: 6000 });
    let fim = false;
    const terminar = (v) => { if (!fim) { fim = true; s.close(); resolve(v); } };
    s.on('connect', () => setTimeout(() => terminar(s.connected ? 'conectado-e-mantido' : 'conectado-e-derrubado'), 1500));
    s.on('disconnect', () => terminar('derrubado-pelo-servidor'));
    s.on('connect_error', (e) => terminar(`erro:${e.message}`));
    setTimeout(() => terminar('timeout'), 8000);
  });
}

async function main() {
  const { mfaSecret } = await fixtures();

  // 1. Login no modo cookie
  let r = await post(`${API}/auth/login`, { headers: MODO, body: { email: 'sessao-painel@teste.invalid', password: SENHA } });
  let j = await r.json();
  let c = cookiesDe(r);
  ok('login (modo cookie) → 200', r.status === 200, r.status);
  ok('corpo do login SEM access_token/refresh_token', !JSON.stringify(j).match(/access_token|refresh_token|eyJ/) && j.data?.sessao === 'cookie', j.data);
  const at = c.td_at, rt = c.td_rt;
  ok('cookie td_at: HttpOnly · Secure · SameSite=Strict · Path=/', at && ['httponly', 'secure', 'samesite=strict', 'path=/'].every((a) => at.attrs.includes(a)), at?.attrs);
  ok('cookie td_rt: HttpOnly · Secure · SameSite=Strict · Path=/api/v1/auth', rt && ['httponly', 'secure', 'samesite=strict', 'path=/api/v1/auth'].every((a) => rt.attrs.includes(a)), rt?.attrs);
  let sessao = jar(c);

  // 2. Uso da sessão e CSRF
  r = await get(`${API}/auth/me`, { headers: MODO, cookie: sessao });
  ok('GET /auth/me com cookie + header → 200', r.status === 200, r.status);
  r = await get(`${API}/auth/me`, { cookie: sessao });
  ok('CSRF: cookie SEM o header X-Auth-Mode → 401 (form/img de outro site não autentica)', r.status === 401, r.status);
  r = await get(`${API}/auth/me`);
  ok('sem cookie → 401', r.status === 401, r.status);

  // 3. Refresh
  r = await post(`${API}/auth/refresh`, { cookie: `td_rt=${rt.valor}` });
  ok('refresh só com o cookie e SEM header → 401 (cookie de refresh não é lido)', r.status === 401, r.status);
  r = await post(`${API}/auth/refresh`, { headers: MODO, cookie: `td_rt=${rt.valor}` });
  j = await r.json();
  const c2 = cookiesDe(r);
  ok('refresh pelo cookie → 200 e corpo SEM tokens (um XSS não lê os tokens novos)', r.status === 200 && !JSON.stringify(j).match(/access_token|refresh_token|eyJ/), { status: r.status, data: j.data });
  ok('refresh regrava os dois cookies com valores novos', c2.td_at?.valor && c2.td_rt?.valor && c2.td_rt.valor !== rt.valor, Object.keys(c2));
  r = await post(`${API}/auth/refresh`, { headers: MODO, cookie: `td_rt=${rt.valor}` });
  ok('refresh ANTIGO reutilizado depois da rotação → 401', r.status === 401, r.status);
  sessao = jar({ ...c, ...c2 });
  r = await get(`${API}/auth/me`, { headers: MODO, cookie: sessao });
  ok('sessão renovada funciona', r.status === 200, r.status);

  // 4. WebSocket
  ok('WebSocket /events com o cookie da sessão → conecta e é mantido', (await conectar('/events', sessao)) === 'conectado-e-mantido');
  ok('WebSocket /chat com o cookie da sessão → conecta e é mantido', (await conectar('/chat', sessao)) === 'conectado-e-mantido');
  const semCookie = await conectar('/events', null);
  ok('WebSocket sem cookie → derrubado pelo servidor', semCookie !== 'conectado-e-mantido', semCookie);

  // 5. Compatibilidade do app mobile (Bearer + refresh no corpo)
  r = await post(`${API}/auth/login`, { body: { email: 'sessao-painel@teste.invalid', password: SENHA } });
  j = await r.json();
  ok('app mobile (sem header): login devolve tokens no corpo e NÃO grava cookie', !!j.data?.access_token && !cookiesDe(r).td_at, Object.keys(j.data ?? {}));
  const r2 = await get(`${API}/auth/me`, { headers: { authorization: `Bearer ${j.data.access_token}` } });
  ok('app mobile: Bearer continua valendo', r2.status === 200, r2.status);
  r = await post(`${API}/auth/refresh`, { body: { refreshToken: j.data.refresh_token } });
  const jr = await r.json();
  ok('app mobile: refresh pelo corpo devolve tokens no corpo', r.status === 200 && !!jr.data?.access_token, r.status);

  // 6. MFA (MASTER_ADMIN) no modo cookie
  await sleep(1000);
  r = await post(`${API}/auth/login`, { headers: MODO, body: { email: 'sessao-master@teste.invalid', password: SENHA } });
  j = await r.json();
  ok('MASTER com MFA: login pede o 2º fator e ainda não grava cookie', j.data?.mfaRequired === true && !cookiesDe(r).td_at, j.data && Object.keys(j.data));
  r = await post(`${API}/auth/mfa/validate`, { headers: MODO, body: { tempToken: j.data.tempToken, code: speakeasy.totp({ secret: mfaSecret, encoding: 'base32' }) } });
  const jm = await r.json();
  const cm = cookiesDe(r);
  ok('MFA validado → cookies gravados e corpo sem tokens', r.status === 200 && !!cm.td_at && !JSON.stringify(jm).match(/access_token|eyJ/), r.status);

  // 7. Logout
  r = await post(`${API}/auth/logout`, { headers: MODO, cookie: sessao });
  const cl = cookiesDe(r);
  ok('logout apaga os dois cookies (Max-Age/Expires no passado)', cl.td_at?.valor === '' && cl.td_rt?.valor === '', cl);
  r = await post(`${API}/auth/refresh`, { headers: MODO, cookie: sessao });
  ok('refresh depois do logout → 401', r.status === 401, r.status);

  // 8. CSP pelo Caddy + endpoint de relatório
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // CA interna do Caddy local
  try {
    const e = await fetch(`${EDGE}/login`);
    const csp = e.headers.get('content-security-policy-report-only') || e.headers.get('content-security-policy');
    ok('Caddy envia CSP (report-only) com report-uri para o backend', !!csp && /report-uri \/api\/v1\/security\/csp-report/.test(csp), csp?.slice(0, 90));
    ok('CSP sem unsafe-inline/unsafe-eval em script-src e com object-src none e frame-ancestors none',
      !!csp && !/script-src[^;]*unsafe/.test(csp) && /object-src 'none'/.test(csp) && /frame-ancestors 'none'/.test(csp));
    ok('Reporting-Endpoints aponta para o próprio host', /csp="https:\/\/localhost\/api\/v1\/security\/csp-report"/.test(e.headers.get('reporting-endpoints') ?? ''), e.headers.get('reporting-endpoints'));
  } catch (err) {
    ok('Caddy acessível em https://localhost', false, err.message);
  }
  r = await fetch(`${API}/security/csp-report`, { method: 'POST', headers: { 'content-type': 'application/csp-report' },
    body: JSON.stringify({ 'csp-report': { 'effective-directive': 'script-src-elem', 'blocked-uri': 'inline', 'document-uri': `${BASE}/financeiro?x=1` } }) });
  ok('POST /security/csp-report (application/csp-report) → 204', r.status === 204, r.status);
  r = await fetch(`${API}/security/csp-report`, { method: 'POST', headers: { 'content-type': 'application/reports+json' },
    body: JSON.stringify([{ type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'https://x.test/a.png', disposition: 'report' } }]) });
  ok('POST /security/csp-report (application/reports+json) → 204', r.status === 204, r.status);
  r = await fetch(`${API}/security/csp-report`, { method: 'POST', headers: { 'content-type': 'application/csp-report' }, body: JSON.stringify({ lixo: 'x'.repeat(40000) }) });
  ok('relatório > 32 KB recusado (413)', r.status === 413, r.status);

  const aprovado = resultados.every((x) => x.ok);
  fs.writeFileSync(path.join(aqui, 'evidencia-sessao.json'), JSON.stringify({ quando: new Date().toISOString(), aprovado, resultados }, null, 2));
  console.log(`\n${aprovado ? '🟢 APROVADO' : '🔴 REPROVADO'} — ${resultados.filter((x) => x.ok).length}/${resultados.length}`);
  process.exit(aprovado ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(2); });
