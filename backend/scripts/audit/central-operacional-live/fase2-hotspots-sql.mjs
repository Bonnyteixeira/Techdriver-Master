// Certificação Fase 2 — Hotspots vs SQL independente.
// O bucketing (Alta ≤30min / Média ≤6h / Baixa ≤24h) é client-side em
// pages/index.tsx (heatPoints useMemo). Reproduz a MESMA regra aqui em Node,
// aplicada a corridas com timestamps CONTROLADOS gravados direto no banco,
// e compara contra uma contagem SQL independente com os mesmos limiares.
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import { createRequire } from 'node:module';
const require = createRequire('file:///C:/Users/Usuario/TechDriver-Master/backend/');
const argon2 = require('argon2');
const { Client } = require('pg');
const { randomUUID } = await import('node:crypto');

const API = 'http://127.0.0.1:3001/api/v1';
const PW = 'HotAudit!2026';
const db = new Client({ host: 'localhost', port: 5434, user: 'techdriver', password: process.env.PGPASSWORD, database: 'techdriver_db' });
await db.connect();
const hash = await argon2.hash(PW, { type: argon2.argon2id });

const tid = randomUUID();
await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'HOT-CO',$2,'hot@x.test','ATIVO','HotCidade','SP',now(),now())`, [tid, `hot-co-${tid.slice(0, 8)}`]);
const uid = randomUUID(), email = `hotadmin-${uid.slice(0, 6)}@x.test`;
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'HotAdmin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) }).then((r) => r.json());
const token = login?.data?.access_token;
const pasId = randomUUID(), pasUid = randomUUID();
await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'HotPax',$3,$4,'PASSENGER','ATIVO',false,now(),now())`, [pasUid, tid, `hotpax-${pasUid.slice(0, 6)}@x.test`, hash]);
await db.query(`INSERT INTO passageiros (id,tenant_id,user_id,name,email,phone,city,status,created_at,updated_at) VALUES ($1,$2,$3,'HotPaxSeed',$4,'11900000000','CidadeHot','ATIVO',now(),now())`, [pasId, tid, pasUid, `hotpaxseed-${pasId.slice(0, 6)}@x.test`]);

function classificar(idadeMin) {
  if (idadeMin <= 30) return 'ALTA';
  if (idadeMin <= 360) return 'MEDIA';
  if (idadeMin <= 1440) return 'BAIXA';
  return 'FORA';
}

// Massa com timestamps EXATOS em cada fronteira e em cada faixa —
// N por faixa escalado em 3 rodadas (100 → 1000 → 10000 no total).
async function gerarMassa(totalPorRodada) {
  const amostras = [
    { label: 'ALTA (5min)', min: 5 }, { label: 'ALTA (29min)', min: 29 },
    { label: 'FRONTEIRA ALTA/MEDIA (30min)', min: 30 }, { label: 'MEDIA (31min)', min: 31 },
    { label: 'MEDIA (200min)', min: 200 }, { label: 'FRONTEIRA MEDIA/BAIXA (360min)', min: 360 },
    { label: 'BAIXA (361min)', min: 361 }, { label: 'BAIXA (1000min)', min: 1000 },
    { label: 'FRONTEIRA BAIXA/FORA (1440min)', min: 1440 }, { label: 'FORA (1441min)', min: 1441 },
    { label: 'FORA (3000min)', min: 3000 },
  ];
  const porAmostra = Math.max(1, Math.floor(totalPorRodada / amostras.length));
  const rows = [];
  for (const a of amostras) {
    for (let i = 0; i < porAmostra; i++) {
      const id = randomUUID();
      const createdAt = new Date(Date.now() - a.min * 60000 - i * 137); // pequeno jitter pra não empilhar no mesmo ms
      rows.push({ id, createdAt, esperado: classificar(a.min) });
    }
  }
  // monta em lotes de 500 linhas por INSERT pra não estourar o limite de parâmetros
  const LOTE = 500;
  for (let i = 0; i < rows.length; i += LOTE) {
    const lote = rows.slice(i, i + LOTE);
    const p2 = [], v2 = [];
    lote.forEach((r, idx) => {
      const b = idx * 6;
      p2.push(`($${b + 1},$${b + 2},$${b + 3},'FINALIZADA','Origem Hot',-21.6,-48.5,$${b + 4},$${b + 5},$${b + 6})`);
      v2.push(r.id, tid, pasId, 'Destino Hot', r.createdAt.toISOString(), r.createdAt.toISOString());
    });
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at) VALUES ${p2.join(',')}`,
      v2,
    );
  }
  return rows;
}

async function rodar(N) {
  await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
  const rows = await gerarMassa(N);

  // 1) Frontend: busca via API real e aplica a MESMA regra de heatPoints
  // (idadeMin = (now - createdAt)/60000, faixas 30/360/1440). ACHADO: GET
  // /corridas tem MAX_PAGE_LIMIT=100 (corridas.service.ts) — a tela real
  // pede limit:300 mas nunca recebe mais que 100 por chamada. Pra testar a
  // LÓGICA de bucketing em si (não a limitação de volume, coberta à parte),
  // pagina até trazer tudo que este teste gerou.
  let corridasApi = [];
  for (let page = 1; ; page++) {
    const r = await fetch(`${API}/corridas?tenantId=${tid}&limit=100&page=${page}`, { headers: { authorization: `Bearer ${token}` } });
    const body = await r.json();
    const pageData = body.data ?? [];
    corridasApi = corridasApi.concat(pageData);
    if (pageData.length < 100) break;
  }
  const now = Date.now();
  const contFrontend = { ALTA: 0, MEDIA: 0, BAIXA: 0, FORA: 0 };
  for (const c of corridasApi) {
    const idadeMin = (now - new Date(c.createdAt).getTime()) / 60000;
    if (idadeMin <= 30) contFrontend.ALTA++;
    else if (idadeMin <= 360) contFrontend.MEDIA++;
    else if (idadeMin <= 1440) contFrontend.BAIXA++;
    else contFrontend.FORA++;
  }

  // 2) SQL independente — mesmos limiares, calculados no próprio Postgres.
  const sql = await db.query(
    `SELECT
       count(*) FILTER (WHERE created_at >= now() - interval '30 minutes')::int AS alta,
       count(*) FILTER (WHERE created_at < now() - interval '30 minutes' AND created_at >= now() - interval '360 minutes')::int AS media,
       count(*) FILTER (WHERE created_at < now() - interval '360 minutes' AND created_at >= now() - interval '1440 minutes')::int AS baixa,
       count(*) FILTER (WHERE created_at < now() - interval '1440 minutes')::int AS fora
     FROM corridas WHERE tenant_id=$1`,
    [tid],
  );
  const contSql = { ALTA: sql.rows[0].alta, MEDIA: sql.rows[0].media, BAIXA: sql.rows[0].baixa, FORA: sql.rows[0].fora };

  console.log(`\nN=${rows.length} corridas geradas com timestamps controlados`);
  console.log(`  Frontend (API + regra client-side): ALTA=${contFrontend.ALTA} MEDIA=${contFrontend.MEDIA} BAIXA=${contFrontend.BAIXA} FORA=${contFrontend.FORA}`);
  console.log(`  SQL independente:                   ALTA=${contSql.ALTA} MEDIA=${contSql.MEDIA} BAIXA=${contSql.BAIXA} FORA=${contSql.FORA}`);
  const divergencia = ['ALTA', 'MEDIA', 'BAIXA', 'FORA'].some((k) => contFrontend[k] !== contSql[k]);
  console.log(`  ${!divergencia ? '🟢 PROVADO' : '🔴 FALHOU'} — 0 divergência entre bucketing client-side e SQL independente`);
  return !divergencia;
}

const resultados = [];
for (const n of [100, 1000, 10000]) {
  resultados.push(await rodar(n));
}

console.log(`\n=== RESUMO FASE 2 HOTSPOTS: ${resultados.filter(Boolean).length}/${resultados.length} rodadas sem divergência ===`);

await db.query('DELETE FROM corridas WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM passageiros WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM users WHERE tenant_id=$1', [tid]);
await db.query('DELETE FROM tenants WHERE id=$1', [tid]);
await db.end();
process.exit(resultados.every(Boolean) ? 0 : 1);
