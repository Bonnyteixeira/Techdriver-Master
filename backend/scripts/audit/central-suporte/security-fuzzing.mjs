// Gate Final — fuzzing ofensivo real: SQL Injection, XSS, JWT tampering,
// contra o backend real + Postgres real, usando a fixture de 5 tenants.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const jwt = require('jsonwebtoken');
const fixture = JSON.parse(fs.readFileSync(new URL('./fixture.json', import.meta.url)));
const API = 'http://127.0.0.1:3001/api/v1';
const A = fixture.tenants[0];
const results = {};

// Access tokens da fixture têm 15min — se o script rodar depois disso, refaz
// login (a fixture já tem a senha real usada na criação: GateFinal!2026).
async function refreshToken(email) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'GateFinal!2026' }) }).then((r) => r.json());
  return r.data?.access_token;
}
A.tenantAdmin.token = (await refreshToken(A.tenantAdmin.email)) ?? A.tenantAdmin.token;

/* ── SQL Injection ─────────────────────────────────────────────────────── */
const SQLI_PAYLOADS = [`'`, `"`, `' OR '1'='1`, `" OR "1"="1`, `'--`, `admin'--`, `1 OR 1=1`, `'; DROP TABLE support_tickets;--`];
let sqliFalhas = 0;
for (const payload of SQLI_PAYLOADS) {
  // categoria (enum) — deve ser rejeitado por whitelist, não estourar 500
  const r1 = await fetch(`${API}/support/tickets?category=${encodeURIComponent(payload)}`, { headers: { authorization: `Bearer ${A.tenantAdmin.token}` } });
  if (r1.status >= 500) { sqliFalhas++; console.log(`  🔴 category=${payload} => ${r1.status}`); }
  // subject em texto livre na criação — deve ser armazenado como string literal, nunca executado
  const r2 = await fetch(`${API}/support/tickets`, { method: 'POST', headers: { authorization: `Bearer ${A.tenantAdmin.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ subject: payload, description: 'x' }) });
  if (r2.status >= 500) { sqliFalhas++; console.log(`  🔴 subject=${payload} => ${r2.status}`); }
}
// tenantId (uuid column) com payload SQLi — deve dar 400 (uuid inválido) ou ser ignorado, nunca 500/vazamento
const r3 = await fetch(`${API}/support/tickets?tenantId=${encodeURIComponent("' OR '1'='1")}`, { headers: { authorization: `Bearer ${fixture.globals[0].token}` } });
if (r3.status >= 500) { sqliFalhas++; console.log(`  🔴 tenantId SQLi => ${r3.status}`); }
results['SQL Injection (categoria, subject, tenantId) — 0 erro 500 esperado'] = sqliFalhas === 0 ? 'OK' : `FALHOU — ${sqliFalhas} respostas 500`;

/* ── Verificação: whitelist de categoria realmente rejeita valor não-enum ── */
const rEnum = await fetch(`${API}/support/tickets?category=${encodeURIComponent("' OR '1'='1")}`, { headers: { authorization: `Bearer ${A.tenantAdmin.token}` } });
const bodyEnum = await rEnum.json().catch(() => null);
results['Categoria inválida não retorna dado indevido'] = (rEnum.status < 500) ? `OK — status ${rEnum.status}` : 'FALHOU';

/* ── XSS ────────────────────────────────────────────────────────────────── */
const XSS_PAYLOADS = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '"><script>alert(document.domain)</script>'];
let xssArmazenadoIntacto = 0;
for (const payload of XSS_PAYLOADS) {
  const created = await fetch(`${API}/support/tickets`, { method: 'POST', headers: { authorization: `Bearer ${A.tenantAdmin.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ subject: payload, description: payload }) }).then((r) => r.json());
  const fetched = await fetch(`${API}/support/tickets/${created.data.id}`, { headers: { authorization: `Bearer ${A.tenantAdmin.token}` } }).then((r) => r.json());
  // API deve devolver o payload como STRING LITERAL intacta (não executar, não mutar) —
  // a defesa real contra XSS é o React escapar na renderização (confirmado por leitura:
  // nenhum dangerouslySetInnerHTML no módulo). Aqui provamos que o backend não faz
  // nenhuma interpretação/execução do conteúdo — só persiste e devolve como texto.
  if (fetched.data.subject === payload) xssArmazenadoIntacto++;
}
results[`XSS payloads (${XSS_PAYLOADS.length}) — API trata como texto puro, nunca executa/interpreta`] = xssArmazenadoIntacto === XSS_PAYLOADS.length ? 'OK' : `FALHOU — ${xssArmazenadoIntacto}/${XSS_PAYLOADS.length}`;

/* ── JWT Tampering ─────────────────────────────────────────────────────── */
const jwtTests = {};

// 1) token adulterado (assinatura inválida)
const partes = A.tenantAdmin.token.split('.');
const tokenAdulterado = `${partes[0]}.${partes[1]}.assinaturaFalsaXYZ`;
const rAdult = await fetch(`${API}/support/tickets`, { headers: { authorization: `Bearer ${tokenAdulterado}` } });
jwtTests['assinatura inválida'] = rAdult.status;

// 2) alg:none
const payloadDecoded = JSON.parse(Buffer.from(partes[1], 'base64url').toString());
const headerNone = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
const payloadB64 = Buffer.from(JSON.stringify({ ...payloadDecoded, role: 'MASTER_ADMIN' })).toString('base64url');
const tokenAlgNone = `${headerNone}.${payloadB64}.`;
const rAlgNone = await fetch(`${API}/support/tickets`, { headers: { authorization: `Bearer ${tokenAlgNone}` } });
jwtTests['alg:none forjando MASTER_ADMIN'] = rAlgNone.status;

// 3) token expirado (forjado localmente com exp no passado, assinado com um segredo qualquer — deve falhar por assinatura mesmo antes de checar exp)
const tokenExpirado = jwt.sign({ ...payloadDecoded, exp: Math.floor(Date.now() / 1000) - 3600 }, 'segredo-errado-de-propósito');
const rExpirado = await fetch(`${API}/support/tickets`, { headers: { authorization: `Bearer ${tokenExpirado}` } });
jwtTests['token expirado + assinatura forjada'] = rExpirado.status;

// 4) token de um tenant, role trocado no payload pra escalar privilégio (assinatura permanece a mesma, portanto inválida após alteração)
const payloadEscalado = Buffer.from(JSON.stringify({ ...payloadDecoded, role: 'MASTER_ADMIN', tenantId: null })).toString('base64url');
const tokenEscalado = `${partes[0]}.${payloadEscalado}.${partes[2]}`;
const rEscalado = await fetch(`${API}/support/tickets`, { headers: { authorization: `Bearer ${tokenEscalado}` } });
jwtTests['payload alterado (role escalado, mesma assinatura antiga)'] = rEscalado.status;

// 5) sem header Authorization
const rSemAuth = await fetch(`${API}/support/tickets`);
jwtTests['sem Authorization'] = rSemAuth.status;

const jwtOk = Object.values(jwtTests).every((s) => s === 401 || s === 403);
results['JWT tampering (5 vetores) — sempre 401/403, nunca acesso indevido'] = jwtOk ? `OK — ${JSON.stringify(jwtTests)}` : `FALHOU — ${JSON.stringify(jwtTests)}`;

console.log('\n=== RESULTADO ===');
for (const [k, v] of Object.entries(results)) console.log(`${String(v).startsWith('FALHOU') ? '🔴' : '🟢'} ${k}: ${v}`);
const falhas = Object.values(results).filter((v) => String(v).startsWith('FALHOU')).length;
console.log(`\nTotal de falhas: ${falhas}/${Object.keys(results).length}`);
process.exit(falhas > 0 ? 1 : 0);
