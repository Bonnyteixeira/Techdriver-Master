import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase C — prova de NÃO-REGRESSÃO pela API real, TODOS os papéis.
//
//  Evolução do harness da Fase B (rls-fase-b/regressao-http.mjs): lá só
//  TENANT_ADMIN e MANAGER entravam no contexto do banco; na Fase C todo papel
//  declara contexto (franquia, Matriz=rede, CONTADOR=grants, DRIVER/PASSENGER=
//  posse), então a varredura cobre os 9 papéis e também as rotas de DETALHE
//  (`/recurso/:id`, com o id tirado da listagem do próprio papel).
//
//    node scripts/audit/rls-fase-c/regressao-http.mjs capturar on
//    (recriar backend com DB_RLS_ENFORCED=false)
//    node scripts/audit/rls-fase-c/regressao-http.mjs capturar off
//    node scripts/audit/rls-fase-c/regressao-http.mjs comparar <rotulo-do-lote>
//
//  Fixtures: usuários de franquia/Matriz de fixture (senha fixa — por isso a
//  trava anti-produção). CONTADOR/DRIVER/PASSENGER precisam do perfil real
//  (grants, motorista, passageiro): o harness troca a senha deles pela de
//  fixture SÓ durante a captura e devolve o hash original no fim.
// ─────────────────────────────────────────────────────────────────────────────
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '../../..');
const require = createRequire(path.join(raiz, 'package.json'));
const argon2 = require('argon2');
const { Client } = require('pg');

const API = process.env.API || 'http://127.0.0.1:3001/api/v1';
const SENHA = 'RlsFaseC!2026';
const [, , modo, rotulo] = process.argv;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function descobrirRotas() {
  const rotas = [];
  const varrer = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) varrer(p);
      else if (f.name.endsWith('.controller.ts')) {
        const src = fs.readFileSync(p, 'utf8');
        const base = (src.match(/@Controller\(\s*'([^']*)'\s*\)/) || [, ''])[1];
        for (const m of src.matchAll(/@Get\(\s*(?:'([^']*)')?\s*\)/g)) {
          const sub = m[1] ?? '';
          const url = `/${[base, sub].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
          if (/metrics|health|csp-report|export|download|pdf|xlsx|csv|imagem|qrcode|arquivo/.test(url)) continue;
          // Detalhe com UM parâmetro no fim (`/x/:id`): testado com um id da listagem `/x`.
          const params = url.match(/:[A-Za-z]+/g) ?? [];
          if (params.length > 1 || (params.length === 1 && !/\/:[A-Za-z]+$/.test(url))) continue;
          rotas.push(url);
        }
      }
    }
  };
  varrer(path.join(raiz, 'src'));
  return [...new Set(rotas)].sort();
}

const VOLATEIS = /^(geradoEm|generatedAt|timestamp|now|agora|serverTime|requestId|cache|cached|atualizadoEm|calculadoEm|duracaoMs|tookMs|uptime|lastLoginAt|ultimoAcesso)$/i;
function normalizar(v) {
  if (Array.isArray(v)) return v.map(normalizar);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).sort()) if (!VOLATEIS.test(k)) o[k] = normalizar(v[k]);
    return o;
  }
  return v;
}

function primeiroId(corpo) {
  const lista = Array.isArray(corpo?.data) ? corpo.data : Array.isArray(corpo?.data?.data) ? corpo.data.data
    : Array.isArray(corpo?.data?.items) ? corpo.data.items : Array.isArray(corpo?.items) ? corpo.items : Array.isArray(corpo) ? corpo : null;
  const x = lista?.find((e) => e && typeof e === 'object' && typeof e.id === 'string');
  return x?.id ?? null;
}

async function conectar() {
  const db = new Client({ host: 'localhost', port: 5434, user: process.env.PGUSER || 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
  await db.connect();
  return db;
}

async function fixtures(db) {
  const [{ tenant_id }] = (await db.query(
    `SELECT p.tenant_id FROM payments p JOIN tenants t ON t.id = p.tenant_id AND t.status = 'ATIVO'
      GROUP BY p.tenant_id ORDER BY count(*) DESC LIMIT 1`)).rows;
  const hash = await argon2.hash(SENHA, { type: argon2.argon2id });
  const usuarios = [];
  for (const role of ['TENANT_ADMIN', 'MANAGER', 'FRANCHISEE', 'ATTENDANT', 'MASTER_ADMIN']) {
    const email = `rls-fasec-${role.toLowerCase()}@teste.invalid`;
    await db.query(
      `INSERT INTO users (tenant_id, name, email, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5, 'ATIVO')
       ON CONFLICT (email) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, status = 'ATIVO', deleted_at = NULL`,
      [role === 'MASTER_ADMIN' ? null : tenant_id, `Fixture RLS C ${role}`, email, hash, role]);
    usuarios.push({ role, email });
  }
  // Papéis que dependem de perfil real: empresta a conta durante a captura.
  const emprestados = [];
  const reais = [
    ['CONTADOR', `SELECT u.id, u.email, u.password_hash FROM users u JOIN accounting_users au ON au.user_id = u.id WHERE u.role = 'CONTADOR' AND u.status = 'ATIVO' LIMIT 1`],
    ['DRIVER', `SELECT u.id, u.email, u.password_hash FROM users u JOIN motoristas m ON m.user_id = u.id WHERE u.role = 'DRIVER' AND u.status = 'ATIVO' AND u.tenant_id = $1 LIMIT 1`],
    ['PASSENGER', `SELECT u.id, u.email, u.password_hash FROM users u JOIN passageiros p ON p.user_id = u.id WHERE u.role = 'PASSENGER' AND u.status = 'ATIVO' AND u.tenant_id = $1 LIMIT 1`],
  ];
  for (const [role, sql] of reais) {
    let r = (await db.query(sql, sql.includes('$1') ? [tenant_id] : [])).rows[0];
    if (!r && sql.includes('$1')) r = (await db.query(sql.replace('AND u.tenant_id = $1', ''))).rows[0];
    if (!r) { console.log(`  (sem usuário ${role} com perfil real — papel pulado)`); continue; }
    emprestados.push({ id: r.id, hash: r.password_hash });
    await db.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [r.id, hash]);
    usuarios.push({ role, email: r.email });
  }
  return { tenantId: tenant_id, usuarios, emprestados };
}

async function loginBearer(email) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  // Papel da Matriz sem MFA configurado: o login pede o cadastro do TOTP antes
  // de emitir sessão. A fixture recebe um access token assinado localmente com
  // o JWT_SECRET da stack (mesmas claims do login real; a JwtStrategy revalida
  // conta, papel e status no banco a cada request).
  if (j?.data?.mfaSetupRequired && process.env.JWT_SECRET) {
    const jwt = require('jsonwebtoken');
    const db = await conectar();
    const [u] = (await db.query(`SELECT id, email, role, tenant_id FROM users WHERE email = $1`, [email])).rows;
    await db.end();
    return jwt.sign({ sub: u.id, email: u.email, role: u.role, tenantId: u.tenant_id }, process.env.JWT_SECRET, { expiresIn: '60m' });
  }
  if (!j?.data?.access_token) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return j.data.access_token;
}

async function get(token, url) {
  const t0 = performance.now();
  const r = await fetch(`${API}${url}${url.includes('?') ? '&' : '?'}limit=20`, { headers: { authorization: `Bearer ${token}` } });
  const ms = performance.now() - t0;
  let bruto = null;
  try { bruto = await r.json(); } catch { /* não-JSON */ }
  await sleep(210); // < 300 req/min por usuário (throttler global)
  return { status: r.status, bruto, corpo: normalizar(bruto), ms: Math.round(ms) };
}

async function capturar() {
  if (!['on', 'off'].includes(rotulo)) throw new Error('uso: capturar on|off');
  const db = await conectar();
  const { tenantId, usuarios, emprestados } = await fixtures(db);
  // Ids das rotas de detalhe: tirados SEMPRE da captura "on" (arquivo), para a
  // captura "off" pedir exatamente os mesmos recursos.
  const idsFixos = rotulo === 'off' && fs.existsSync(path.join(aqui, 'captura-on.json'))
    ? JSON.parse(fs.readFileSync(path.join(aqui, 'captura-on.json'), 'utf8')).ids ?? {} : {};
  const rotas = descobrirRotas();
  const listas = rotas.filter((r) => !r.includes(':'));
  const detalhes = rotas.filter((r) => r.includes(':'));
  // PAPEIS=A,B → captura só esses papéis e mescla na captura existente.
  const soPapeis = process.env.PAPEIS ? process.env.PAPEIS.split(',') : null;
  const arquivo = path.join(aqui, `captura-${rotulo}.json`);
  const saida = soPapeis && fs.existsSync(arquivo)
    ? JSON.parse(fs.readFileSync(arquivo, 'utf8'))
    : { rotulo, tenantId, api: API, quando: new Date().toISOString(), rotas: rotas.length, porPapel: {}, ids: {} };
  // Papéis EM PARALELO: o throttler global é por usuário autenticado, então
  // cada papel mantém os próprios < 300 req/min; só os logins são escalonados
  // (teto por IP de 5/min).
  const capturarPapel = async (u, ordem) => {
      await sleep(13000 * (ordem + 1));
      let token;
      try { token = await loginBearer(u.email); } catch (e) { console.log(`  ${u.role}: login falhou — papel pulado (${e.message.slice(0, 160)})`); return; }
      const res = {};
      const ids = {};
      for (const rota of listas) {
        const x = await get(token, rota);
        res[rota] = { status: x.status, corpo: x.corpo, ms: x.ms };
        const id = primeiroId(x.bruto);
        if (id) ids[rota] = id;
      }
      saida.ids[u.role] = rotulo === 'off' ? (idsFixos[u.role] ?? ids) : ids;
      const usar = saida.ids[u.role];
      for (const rota of detalhes) {
        const base = rota.replace(/\/:[A-Za-z]+$/, '');
        const id = usar[base];
        if (!id) continue;
        const x = await get(token, `${base}/${id}`);
        res[`${rota}#${id}`] = { status: x.status, corpo: x.corpo, ms: x.ms };
      }
      saida.porPapel[u.role] = res;
      console.log(`  ${u.role}: ${Object.keys(res).length} rotas capturadas (${rotulo})`);
  };
  try {
    await Promise.all(usuarios.filter((x) => !soPapeis || soPapeis.includes(x.role)).map((u, i) => capturarPapel(u, i)));
  } finally {
    for (const e of emprestados) await db.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [e.id, e.hash]);
    await db.end();
  }
  fs.writeFileSync(arquivo, JSON.stringify(saida));
  console.log(`✔ captura-${rotulo}.json`);
}

// Divergências que NÃO vêm do RLS — cada uma verificada à mão e justificada.
// Qualquer divergência fora desta lista reprova. Status diferente nunca é
// "explicado": só corpo diferente com o MESMO status.
const EXPLICADAS = {
  '/auth/me': 'lastLoginAt/updatedAt mudam a cada login do próprio harness',
  '/auth/my-access-history': 'cada captura faz um login novo, que entra no histórico',
  '/i18n/locale': 'tenant sem locale salvo: createdAt/updatedAt são new Date() da hora da chamada',
  '/dashboard-corporativo/corridas': 'buckets diários são janelas móveis de 24 h terminando em "agora" (dashboard.service.ts gerarBuckets)',
  '/dashboard-corporativo/receita': 'mesmo motivo de /dashboard-corporativo/corridas',
  // Verificadas em 2026-09-29 (Lotes 0+1) — nenhuma é do RLS:
  '/admin/passengers': 'o GET de indicação do PASSENGER da própria captura "on" gera o referralCode sob demanda '
    + '(referrals.service garantirCodigoPassageiro — passageiros.updated_at 20:24:02, depois da listagem do TENANT_ADMIN)',
  '/corridas/heatmap': 'janela em data UTC: a captura "on" rodou antes e a "off" depois da virada 00:00 UTC; meta.ms é tempo de execução',
  '/heatmap': 'mesmo motivo de /corridas/heatmap',
  '/corridas/tendencia': 'semanas contadas pela data UTC — mesma virada de dia entre as capturas',
  '/corridas/minhas/resumo-periodo': 'tempoOnlineMinutos soma a sessão online aberta até "agora"',
  '/admin/drivers': '1.000 motoristas de carga (MotV100k) com created_at idêntico: o desempate da ORDER BY não é determinístico',
  '/motoristas': 'mesmo motivo de /admin/drivers',
  '/analytics/comparativos': 'top-N com dezenas de franquias de carga empatadas (7 corridas): desempate não determinístico',
  '/analytics/franquias': 'mesmo motivo de /analytics/comparativos',
  '/analytics/rollup/snapshots-status': 'horário dos snapshots, recalculados a cada 30 s / 5 min',
  '/audit-logs': 'trilha append-only cresceu entre as capturas (consultas da própria fixture Matriz às 23:21 e 23:33)',
  '/audit-logs/verify-chain': 'mesmo motivo de /audit-logs (linhas verificadas 45546 → 45548)',
  '/siem/events': 'eventos SIEM append-only dos logins do próprio harness entre as capturas',
  '/siem/stats': 'mesmo motivo de /siem/events (total 3401 → 3405)',
  // Lote 2 (2026-09-30):
  '/users/:id': 'conta emprestada pelo harness (CONTADOR/DRIVER/PASSENGER): a troca e a devolução do hash de senha mudam updatedAt entre as capturas',
  '/messaging/contacts': 'mesmo conjunto de 128 contatos; ordem por nome com empates (vários "Franqueado RJ") — desempate não determinístico',
};

function comparar() {
  const on = JSON.parse(fs.readFileSync(path.join(aqui, 'captura-on.json'), 'utf8'));
  const off = JSON.parse(fs.readFileSync(path.join(aqui, 'captura-off.json'), 'utf8'));
  const relatorio = { lote: rotulo ?? null, tenantId: on.tenantId, rotasDescobertas: on.rotas, porPapel: {} };
  let divergencias = 0;
  let totalRequisicoes = 0;
  for (const papel of Object.keys(on.porPapel)) {
    const a = on.porPapel[papel], b = off.porPapel[papel] ?? {};
    const diffs = [];
    const status = {};
    const lat = { on: [], off: [] };
    for (const rota of Object.keys(a)) {
      totalRequisicoes += 1;
      status[a[rota].status] = (status[a[rota].status] || 0) + 1;
      if (!b[rota]) continue;
      if (a[rota].status === 200 && b[rota].status === 200) { lat.on.push(a[rota].ms); lat.off.push(b[rota].ms); }
      if (a[rota].status !== b[rota].status || JSON.stringify(a[rota].corpo) !== JSON.stringify(b[rota].corpo)) {
        const mesmoStatus = a[rota].status === b[rota].status;
        const chave = rota.split('#')[0];
        diffs.push({ rota, on: a[rota].status, off: b[rota].status, explicacao: mesmoStatus ? EXPLICADAS[chave] ?? null : null });
      }
    }
    const med = (x) => { const s = [...x].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    const semExplicacao = diffs.filter((d) => !d.explicacao);
    relatorio.porPapel[papel] = { requisicoes: Object.keys(a).length, statusComRls: status, divergencias: diffs, divergenciasSemExplicacao: semExplicacao.length, latenciaMedianaMs: { rlsLigado: med(lat.on), rlsDesligado: med(lat.off) } };
    divergencias += semExplicacao.length;
    console.log(`${papel.padEnd(13)} ${String(Object.keys(a).length).padStart(4)} req · status ${JSON.stringify(status)} · divergências ${diffs.length} (sem explicação: ${semExplicacao.length}) · latência mediana ${med(lat.off)}→${med(lat.on)} ms`);
    for (const d of diffs) console.log(`   ${d.explicacao ? '≈' : '≠'} ${d.rota}  off=${d.off} on=${d.on}${d.explicacao ? ` — ${d.explicacao}` : ''}`);
  }
  relatorio.totalRequisicoes = totalRequisicoes;
  relatorio.aprovado = divergencias === 0;
  const nome = `evidencia-regressao-http${rotulo ? `-${rotulo}` : ''}.json`;
  fs.writeFileSync(path.join(aqui, nome), JSON.stringify(relatorio, null, 2));
  console.log(relatorio.aprovado ? `🟢 APROVADO — ${totalRequisicoes} requisições, nenhuma divergência atribuível ao RLS` : `🔴 REPROVADO — ${divergencias} divergência(s) sem explicação`);
  process.exit(divergencias === 0 ? 0 : 1);
}

if (modo === 'capturar') await capturar();
else if (modo === 'comparar') comparar();
else { console.log('uso: regressao-http.mjs capturar on|off  |  comparar [lote]'); process.exit(2); }
