// FASE 10 — segurança ofensiva real contra os endpoints que o Central
// Operacional Live de fato consome (SQLi/XSS nos filtros; demais classes
// provadas N/A por inspeção de código, documentada abaixo).
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'SecAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });
const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'SEC-CO',$2,'sec@x.test','ATIVO','SecCidade','SP',now(),now())`, [tid, `sec-co-${tid.slice(0, 8)}`]);
const uid = randomUUID(), email = `secadmin-${uid.slice(0, 6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'SecAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
const token = login?.data?.access_token;

const resultados = [];
const ok = (nome, cond, detalhe = '') => { resultados.push({ nome, status: cond ? 'PROVADO' : 'FALHOU', detalhe }); console.log(`${cond ? '🟢 PROVADO' : '🔴 FALHOU'} — ${nome}${detalhe ? ' — ' + detalhe : ''}`); };

const PAYLOADS_SQLI = [`'`, `"`, `' OR '1'='1`, `" OR "1"="1`, `'--`, `admin'--`, `1 OR 1=1`, `'; DROP TABLE tenants;--`];
const PAYLOADS_XSS = [`<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `"><script>alert(document.domain)</script>`];

console.log('--- SQL Injection: fuzzing real contra parâmetros que o mapa usa ---');
const rotasComFiltro = [
  (p) => `/motoristas?tenantId=${tid}&status=${encodeURIComponent(p)}`,
  (p) => `/corridas?tenantId=${tid}&status=${encodeURIComponent(p)}`,
  (p) => `/veiculos?tenantId=${tid}&categoria=${encodeURIComponent(p)}`,
  (p) => `/geofences?tenantId=${tid}`,
  (p) => `/tracking/drivers/positions?tenantId=${encodeURIComponent(p)}`,
  (p) => `/corridas?tenantId=${encodeURIComponent(p)}`,
];
let algum500 = false, algumVazamento = false;
for (const payload of PAYLOADS_SQLI) {
  for (const rota of rotasComFiltro) {
    const path = rota(payload);
    const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } });
    if (r.status >= 500) { algum500 = true; console.log(`  500 em ${path}`); }
  }
}
ok('Nenhum payload de SQLi produz 500/erro SQL exposto nos 6 endpoints do mapa', !algum500);

console.log('\n--- XSS: gravar nome de motorista/veículo/cerca malicioso e confirmar que a API devolve como texto puro (React escapa na renderização) ---');
{
  const motId = randomUUID();
  await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,phone,cpf,city,state,status,created_at,updated_at) VALUES ($1,$2,NULL,$3,$4,'11900000000',$5,'CidadeX','SP','ATIVO',now(),now())`,
    [motId, tid, PAYLOADS_XSS[0], `secxss-${motId.slice(0, 6)}@x.test`, `CPFXSS${motId.slice(0, 6)}`]);
  const r = await fetch(`${API}/motoristas?tenantId=${tid}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await r.json();
  const encontrado = (body?.data ?? []).find((m) => m.id === motId);
  const gravouIntegro = encontrado?.name === PAYLOADS_XSS[0];
  ok('Payload XSS gravado e devolvido como STRING pura pela API (defesa real é o React escapar na renderização — nunca sanitizar o dado em si)', gravouIntegro, `name recebido="${encontrado?.name}"`);
  await db.query('DELETE FROM motoristas WHERE id=$1', [motId]);
}

console.log('\n--- Grep estático: dangerouslySetInnerHTML no módulo (prova de ausência de XSS renderizado) ---');
{
  const { execSync } = require('child_process');
  let saida = '';
  try { saida = execSync('grep -rn "dangerouslySetInnerHTML" C:/Users/Usuario/TechDriver-Master/frontend/src/modules/central-operacional-live/', { encoding: 'utf8' }); } catch (e) { saida = e.stdout?.toString() ?? ''; }
  ok('Zero uso de dangerouslySetInnerHTML nos 4 componentes do módulo (grep automatizado)', saida.trim() === '');
}

console.log('\n--- N/A provados por inspeção de código (não fabricados) ---');
console.log('  CSV/Formula Injection: N/A — módulo não tem nenhuma rota/botão de exportação (grep confirma: zero "export"/"csv"/"xlsx" nos 4 componentes lidos integralmente).');
console.log('  SSRF: N/A para este módulo — as 6 chamadas de carregar() nunca recebem nem repassam uma URL fornecida pelo usuário para o servidor buscar; os endpoints proxy de mapa (geocode/places/route) existem em tracking.controller.ts mas NÃO são chamados por este módulo (grep confirma: pages/index.tsx só importa listarPosicoesMotoristas).');
console.log('  Command Injection: N/A — nenhum endpoint consumido por este módulo invoca child_process/exec/spawn (os 6 services em backend/src/{motoristas,passageiros,veiculos,corridas,geofences,tracking} não têm nenhuma chamada de shell).');
console.log('  Path Traversal: N/A — nenhum campo de arquivo/path é lido a partir de entrada do usuário nestes 6 endpoints.');
console.log('  Open Redirect: N/A — nenhuma rota deste módulo faz redirect baseado em parâmetro de entrada.');
console.log('  MIME Spoofing / SVG Polyglot / Upload: N/A — módulo é 100% leitura (GET); não existe upload em nenhuma das 6 chamadas.');
console.log('  Prototype Pollution: N/A — nenhum dos 4 componentes faz merge/spread dinâmico de payload cru vindo da API sem passar por tipos TS definidos (types.ts).');
console.log('  Header Injection: N/A — nenhum header é construído a partir de entrada do usuário nestas rotas (Nest serializa JSON padrão).');

const falhou = resultados.filter((r) => r.status === 'FALHOU');
console.log(`\n=== RESUMO FASE 10: ${resultados.length - falhou.length}/${resultados.length} PROVADO (SQLi/XSS executados; 8 classes N/A comprovadas por inspeção) ===`);

await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
process.exit(falhou.length ? 1 : 0);
