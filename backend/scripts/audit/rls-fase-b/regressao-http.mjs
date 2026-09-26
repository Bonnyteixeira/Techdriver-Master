import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
// ─────────────────────────────────────────────────────────────────────────────
//  RLS Fase B — prova de NÃO-REGRESSÃO pela API real.
//
//  Varre TODAS as rotas GET sem parâmetro de rota do backend (descobertas nos
//  *.controller.ts) como um TENANT_ADMIN e um MANAGER de franquias reais e
//  grava status + corpo normalizado. Rodar duas vezes — com a stack em
//  DB_RLS_ENFORCED=true e =false — e depois comparar:
//
//    node scripts/audit/rls-fase-b/regressao-http.mjs capturar on
//    (recriar backend com DB_RLS_ENFORCED=false)
//    node scripts/audit/rls-fase-b/regressao-http.mjs capturar off
//    node scripts/audit/rls-fase-b/regressao-http.mjs comparar
//
//  Fixtures: cria (uma vez) usuários de franquia com senha de fixture — por
//  isso a trava anti-produção acima.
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

const API = process.env.API || 'http://127.0.0.1:3000/api/v1';
const SENHA = 'RlsFaseB!2026';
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
          if (url.includes(':') || /metrics|health|csp-report|export|download|pdf|xlsx|csv/.test(url)) continue;
          rotas.push(url);
        }
      }
    }
  };
  varrer(path.join(raiz, 'src'));
  return [...new Set(rotas)].sort();
}

// Remove o que muda a cada chamada independentemente do RLS (relógio, ids de
// request, cache) para a comparação olhar só os DADOS.
const VOLATEIS = /^(geradoEm|generatedAt|timestamp|now|agora|serverTime|requestId|cache|cached|atualizadoEm|calculadoEm|duracaoMs|tookMs|uptime)$/i;
function normalizar(v) {
  if (Array.isArray(v)) return v.map(normalizar);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).sort()) if (!VOLATEIS.test(k)) o[k] = normalizar(v[k]);
    return o;
  }
  return v;
}

async function fixtures() {
  const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
  await db.connect();
  // Franquia com dados em várias tabelas com RLS (pagamentos, carteiras, corridas).
  const [{ tenant_id }] = (await db.query(
    `SELECT p.tenant_id FROM payments p JOIN tenants t ON t.id = p.tenant_id AND t.status = 'ATIVO'
      GROUP BY p.tenant_id ORDER BY count(*) DESC LIMIT 1`)).rows;
  const hash = await argon2.hash(SENHA, { type: argon2.argon2id });
  const usuarios = [];
  for (const role of ['TENANT_ADMIN', 'MANAGER']) {
    const email = `rls-faseb-${role.toLowerCase()}@teste.invalid`;
    await db.query(
      `INSERT INTO users (tenant_id, name, email, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5, 'ATIVO')
       ON CONFLICT (email) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, password_hash = EXCLUDED.password_hash, status = 'ATIVO', deleted_at = NULL`,
      [tenant_id, `Fixture RLS ${role}`, email, hash, role]);
    usuarios.push({ role, email });
  }
  await db.end();
  return { tenantId: tenant_id, usuarios };
}

async function loginBearer(email) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: SENHA }) });
  const j = await r.json();
  if (!j?.data?.access_token) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return j.data.access_token;
}

async function capturar() {
  if (!['on', 'off'].includes(rotulo)) throw new Error('uso: capturar on|off');
  const { tenantId, usuarios } = await fixtures();
  const rotas = descobrirRotas();
  const saida = { rotulo, tenantId, api: API, quando: new Date().toISOString(), rotas: rotas.length, porPapel: {} };
  for (const u of usuarios) {
    const token = await loginBearer(u.email);
    const res = {};
    for (const rota of rotas) {
      const t0 = performance.now();
      const r = await fetch(`${API}${rota}?limit=20`, { headers: { authorization: `Bearer ${token}` } });
      const ms = performance.now() - t0;
      let corpo = null;
      try { corpo = normalizar(await r.json()); } catch { /* não-JSON */ }
      res[rota] = { status: r.status, corpo, ms: Math.round(ms) };
      await sleep(220); // < 300 req/min por usuário (throttler global)
    }
    saida.porPapel[u.role] = res;
    console.log(`  ${u.role}: ${rotas.length} rotas capturadas (${rotulo})`);
  }
  fs.writeFileSync(path.join(aqui, `captura-${rotulo}.json`), JSON.stringify(saida));
  console.log(`✔ captura-${rotulo}.json`);
}

// Divergências que NÃO vêm do RLS — cada uma verificada à mão (2026-09-26) e
// justificada aqui. Qualquer divergência fora desta lista reprova.
const EXPLICADAS = {
  '/auth/me': 'lastLoginAt/updatedAt mudam a cada login do próprio harness',
  '/auth/my-access-history': 'cada captura faz um login novo, que entra no histórico',
  '/i18n/locale': 'tenant sem locale salvo: createdAt/updatedAt são new Date() da hora da chamada',
  '/dashboard-corporativo/corridas': 'buckets diários são janelas móveis de 24 h terminando em "agora" (dashboard.service.ts gerarBuckets); '
    + 'as capturas rodaram em horários diferentes e há corridas finalizadas em 15/09 13:56–13:58, exatamente entre os dois cortes',
  '/dashboard-corporativo/receita': 'mesmo motivo de /dashboard-corporativo/corridas (receita das mesmas corridas)',
};

function comparar() {
  const on = JSON.parse(fs.readFileSync(path.join(aqui, 'captura-on.json'), 'utf8'));
  const off = JSON.parse(fs.readFileSync(path.join(aqui, 'captura-off.json'), 'utf8'));
  const relatorio = { tenantId: on.tenantId, rotas: on.rotas, porPapel: {} };
  let divergencias = 0;
  for (const papel of Object.keys(on.porPapel)) {
    const a = on.porPapel[papel], b = off.porPapel[papel];
    const diffs = [];
    const status = {};
    const lat = { on: [], off: [] };
    for (const rota of Object.keys(a)) {
      status[a[rota].status] = (status[a[rota].status] || 0) + 1;
      if (a[rota].status === 200 && b[rota]?.status === 200) { lat.on.push(a[rota].ms); lat.off.push(b[rota].ms); }
      if (a[rota].status !== b[rota]?.status || JSON.stringify(a[rota].corpo) !== JSON.stringify(b[rota]?.corpo)) {
        const mesmoStatus = a[rota].status === b[rota]?.status;
        diffs.push({
          rota, on: a[rota].status, off: b[rota]?.status,
          corpoIgual: JSON.stringify(a[rota].corpo) === JSON.stringify(b[rota]?.corpo),
          // Status diferente nunca é "explicado": só corpo com mesmo status.
          explicacao: mesmoStatus ? EXPLICADAS[rota] ?? null : null,
        });
      }
    }
    const med = (x) => { const s = [...x].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    const semExplicacao = diffs.filter((d) => !d.explicacao);
    relatorio.porPapel[papel] = { statusComRls: status, divergencias: diffs, divergenciasSemExplicacao: semExplicacao.length, latenciaMedianaMs: { rlsLigado: med(lat.on), rlsDesligado: med(lat.off) } };
    divergencias += semExplicacao.length;
    console.log(`${papel}: ${Object.keys(a).length} rotas · status com RLS ${JSON.stringify(status)} · divergências ${diffs.length} (sem explicação: ${semExplicacao.length}) · latência mediana ${med(lat.off)}→${med(lat.on)} ms`);
    for (const d of diffs) console.log(`   ${d.explicacao ? '≈' : '≠'} ${d.rota}  off=${d.off} on=${d.on} corpoIgual=${d.corpoIgual}${d.explicacao ? ` — ${d.explicacao}` : ''}`);
  }
  relatorio.aprovado = divergencias === 0;
  fs.writeFileSync(path.join(aqui, 'evidencia-regressao-http.json'), JSON.stringify(relatorio, null, 2));
  console.log(relatorio.aprovado ? '🟢 APROVADO — nenhuma divergência atribuível ao RLS' : `🔴 REPROVADO — ${divergencias} divergência(s) sem explicação`);
  process.exit(divergencias === 0 ? 0 : 1);
}

if (modo === 'capturar') await capturar();
else if (modo === 'comparar') comparar();
else { console.log('uso: regressao-http.mjs capturar on|off  |  comparar'); process.exit(2); }
