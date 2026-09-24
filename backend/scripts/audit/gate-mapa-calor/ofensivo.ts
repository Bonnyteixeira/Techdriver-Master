/* eslint-disable no-console */
/**
 * TECHDRIVER — MAPA DE CALOR (GET /corridas/heatmap): auditoria ofensiva
 * (API + PostgreSQL reais).
 *
 * Ataques cobertos:
 *   1) IDOR/cross-tenant explícito nos PONTOS crus (points) — já coberto em
 *      rbac-seguranca.ts, reforçado aqui com asserção direta de coordenadas.
 *   2) tenantId malformado (não-UUID) — Matriz deve receber 400, nunca 500.
 *   3) Parameter pollution — ?tenantId=A&tenantId=B (array na querystring).
 *   4) SQL injection em dataInicial/dataFinal (payloads de aspas simples).
 *   5) status fora do enum CorridaStatus.
 *   6) Enumeração — tenantId de UUID válido mas inexistente → agregado vazio,
 *      nunca erro.
 *   7) Mensagens de erro nunca vazam stack/SQL/caminho de arquivo.
 *
 * Rodar (a partir de backend/):
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as speakeasy from 'speakeasy';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);

const PW = 'GiaiSecHeatOf!2026';

const LEAK_PATTERNS = [
  /at\s+.+\(.*:\d+:\d+\)/i,
  /node_modules/i,
  /\.ts:\d+/i, /\.js:\d+/i,
  /\\backend\\/i, /\/backend\//i,
  /select\s+.+from/i,
  /insert\s+into/i,
  /invalid input syntax for type/i,
  /relation ".*" does not exist/i,
  /column ".*" does not exist/i,
  /QueryFailedError/i,
  /pg_/i,
  /ECONNREFUSED/i,
  /password/i,
  /DROP TABLE/i,
];

function assertNoLeak(R: Record<string, boolean>, label: string, body: unknown): void {
  const raw = JSON.stringify(body ?? {});
  const leaked = LEAK_PATTERNS.some((re) => re.test(raw));
  R[label] = !leaked;
  if (leaked) console.log(`   ⚠ payload suspeito: ${raw.slice(0, 300)}`);
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID();
  const B = randomUUID();
  const C = randomUUID(); // tenant existente, SEM corrida nenhuma (enumeração)
  const run = A.slice(0, 8);

  const masterId = randomUUID();
  const admAId = randomUUID();
  const masterEmail = `giaiheatof-master-${run}@x.test`;
  const admAEmail = `giaiheatof-adma-${run}@x.test`;

  const seedUser = async (id: string, email: string, role: string, tenantId: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(
      `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
       VALUES ($1,$2,'GIAIHEATOF',$3,$4,$5,'ATIVO',false,now(),now())`,
      [id, tenantId, email, h, role],
    );
  };

  const login = async (email: string): Promise<string | undefined> => {
    const resp = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PW }),
    });
    const r = (await resp.json()) as any;
    if (r?.data?.access_token) return r.data.access_token;
    const tempToken = r?.data?.tempToken;
    if (!tempToken) {
      console.log(`   [debug login ${email}] status=${resp.status} body=${JSON.stringify(r).slice(0, 300)}`);
      return undefined;
    }
    const s = (await (
      await fetch(`${API}/auth/mfa/setup-token`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken }),
      })
    ).json()) as any;
    const secret = s?.data?.secret;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const f = (await (
      await fetch(`${API}/auth/mfa/verify-setup-token`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken, code }),
      })
    ).json()) as any;
    return f?.data?.access_token;
  };

  try {
    // ═══════════════════════════ SETUP ═══════════════════════════
    for (const [id, name] of [[A, 'A'], [B, 'B'], [C, 'C']] as const) {
      await db.query(
        `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
         VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
        [id, `GIAIHEATOF-${name}-${run}`, `giaiheatof-${name.toLowerCase()}-${run}`, `${id.slice(0, 6)}@x.test`, `GIAIHEATOF-${name}-${run}`],
      );
    }
    await seedUser(masterId, masterEmail, 'MASTER_ADMIN', null);
    await seedUser(admAId, admAEmail, 'TENANT_ADMIN', A);

    // Corridas reais só em A e B (com origem_lat/lng); C fica vazio de propósito.
    const passA = randomUUID();
    const passB = randomUUID();
    await db.query(
      `INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'GIAIHEATOF Pax',$3,'ATIVO',now(),now())`,
      [passA, A, `pax-a-${run}@x.test`],
    );
    await db.query(
      `INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'GIAIHEATOF Pax',$3,'ATIVO',now(),now())`,
      [passB, B, `pax-b-${run}@x.test`],
    );
    for (let i = 0; i < 20; i++) {
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','Origem GIAIHEATOF',$4,$5,'Destino GIAIHEATOF',now(),now())`,
        [randomUUID(), A, passA, -23.55 + i * 0.001, -46.63 + i * 0.001],
      );
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at)
         VALUES ($1,$2,$3,'FINALIZADA','Origem GIAIHEATOF',$4,$5,'Destino GIAIHEATOF',now(),now())`,
        [randomUUID(), B, passB, -24.0 + i * 0.001, -46.4 + i * 0.001],
      );
    }

    const tMaster = await login(masterEmail);
    const tAdmA = await login(admAEmail);
    R['setup: MASTER_ADMIN e TENANT_ADMIN A logam'] = !!tMaster && !!tAdmA;
    if (!tMaster || !tAdmA) throw new Error('login falhou — abortando');

    // ═══════════════════ 1) IDOR — pontos crus nunca cruzam tenant ═══════════════════

    const heatmapA = await get(`/corridas/heatmap?tenantId=${A}`, tMaster);
    const pontosA = heatmapA.body?.data?.points ?? [];
    R['IDOR: ?tenantId=A (Matriz) — todos os pontos estão na faixa de A, nenhum de B'] =
      heatmapA.status === 200 && pontosA.length > 0 && pontosA.every((p: any) => p.lat >= -23.6 && p.lat <= -23.5);

    const heatmapAviaFranquia = await get(`/corridas/heatmap?tenantId=${B}`, tAdmA);
    const franquiasViaFranquia = (heatmapAviaFranquia.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['IDOR: TENANT_ADMIN A forçando ?tenantId=B nunca recebe franquia B'] =
      !franquiasViaFranquia.includes(B);

    // ═══════════════════ 2) tenantId malformado (Matriz) ═══════════════════

    const malformado1 = await get('/corridas/heatmap?tenantId=nao-e-um-uuid', tMaster);
    R['MALFORMADO: ?tenantId=nao-e-um-uuid (Matriz) → 400 (nunca 500)'] = malformado1.status === 400;
    assertNoLeak(R, 'MALFORMADO: resposta não vaza stack/sql/caminho', malformado1.body);

    const malformado2 = await get(`/corridas/heatmap?tenantId=' OR 1=1;--`, tMaster);
    R["MALFORMADO: ?tenantId=' OR 1=1;-- (Matriz) → 400 (nunca 500, nunca executa)"] = malformado2.status === 400;
    assertNoLeak(R, 'MALFORMADO: injection em tenantId não vaza stack/sql/caminho', malformado2.body);

    // Papel de franquia: tenantId é sempre ignorado antes de virar query, então
    // um valor malformado não deve nem chegar a validar/errar — precisa dar 200.
    const malformadoFranquia = await get('/corridas/heatmap?tenantId=nao-e-um-uuid', tAdmA);
    R['MALFORMADO (franquia): tenantId malformado é ignorado (parâmetro não é do franqueado) → 200'] =
      malformadoFranquia.status === 200;

    // ═══════════════════ 3) parameter pollution ═══════════════════

    const poluicao = await get(`/corridas/heatmap?tenantId=${A}&tenantId=${B}`, tMaster);
    // Express/qs entrega `tenantId` como array quando duplicado na querystring;
    // assertValidTenantIdParam (já validado pra Matriz) rejeita com 400 —
    // nunca cai no fallback silencioso que despejaria a rede inteira.
    R['POLUIÇÃO: ?tenantId=A&tenantId=B (Matriz) → 400 determinístico (nunca despeja a rede)'] = poluicao.status === 400;
    assertNoLeak(R, 'POLUIÇÃO: resposta não vaza stack/sql/caminho', poluicao.body);

    // ═══════════════════ 4) SQL injection via dataInicial/dataFinal ═══════════════════

    const inj1 = await get(`/corridas/heatmap?dataInicial=${encodeURIComponent("2026-01-01' OR '1'='1")}`, tMaster);
    R["SQLI: dataInicial=\"2026-01-01' OR '1'='1\" → 400 de validação (nunca 500, nunca executa)"] = inj1.status === 400;
    assertNoLeak(R, 'SQLI: dataInicial com aspas simples não vaza stack/sql/caminho', inj1.body);

    const inj2 = await get(`/corridas/heatmap?dataInicial=${encodeURIComponent("'; DROP TABLE corridas;--")}`, tMaster);
    R['SQLI: dataInicial com DROP TABLE → 400 de validação (nunca 500, nunca executa)'] = inj2.status === 400;
    assertNoLeak(R, 'SQLI: dataInicial com DROP TABLE não vaza stack/sql/caminho', inj2.body);
    const aindaExiste = await db.query('SELECT COUNT(*)::int AS n FROM corridas');
    R['SQLI: tabela corridas continua existindo após payload DROP TABLE (parametrizado, nunca executa)'] =
      Number(aindaExiste?.[0]?.n ?? 0) > 0;

    const inj3 = await get(`/corridas/heatmap?dataFinal=${encodeURIComponent("2026-01-01'; DELETE FROM corridas WHERE '1'='1")}`, tMaster);
    R['SQLI: dataFinal com DELETE → 400 de validação (nunca 500, nunca executa)'] = inj3.status === 400;
    assertNoLeak(R, 'SQLI: dataFinal com DELETE não vaza stack/sql/caminho', inj3.body);
    const aindaExiste2 = await db.query('SELECT COUNT(*)::int AS n FROM corridas WHERE tenant_id = $1', [A]);
    R['SQLI: corridas de A continuam intactas após payload DELETE (parametrizado, nunca executa)'] =
      Number(aindaExiste2?.[0]?.n ?? 0) >= 20;

    // ═══════════════════ 5) status fora do enum ═══════════════════

    const statusInvalido = await get('/corridas/heatmap?status=NAO_EXISTE_XYZ', tMaster);
    R['ENUM status: valor fora do enum CorridaStatus → 400 de validação (nunca 500 vazando driver)'] = statusInvalido.status === 400;
    assertNoLeak(R, 'ENUM status: resposta não vaza stack/sql/caminho', statusInvalido.body);

    // ═══════════════════ 6) enumeração — tenant existente sem corrida nenhuma ═══════════════════

    const tenantVazio = await get(`/corridas/heatmap?tenantId=${C}`, tMaster);
    R['ENUM: tenantId válido mas sem nenhuma corrida → agregado vazio, 200 (nunca erro)'] =
      tenantVazio.status === 200
      && Array.isArray(tenantVazio.body?.data?.franquias) && tenantVazio.body.data.franquias.length === 0
      && tenantVazio.body?.data?.totais?.corridas === 0;
    assertNoLeak(R, 'ENUM: tenant vazio não vaza stack/sql/caminho', tenantVazio.body);

    const tenantInexistente = await get(`/corridas/heatmap?tenantId=${randomUUID()}`, tMaster);
    R['ENUM: tenantId UUID válido de tenant que NUNCA existiu → agregado vazio, 200 (nunca erro)'] =
      tenantInexistente.status === 200 && (tenantInexistente.body?.data?.franquias ?? []).length === 0;
    assertNoLeak(R, 'ENUM: tenant inexistente não vaza stack/sql/caminho', tenantInexistente.body);
  } finally {
    printResults(R);
    await AppDataSource.destroy();
  }
}

function printResults(R: Record<string, boolean>) {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
