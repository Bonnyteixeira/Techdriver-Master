/* eslint-disable no-console */
/**
 * TECHDRIVER — MAPA DE CALOR (GET /corridas/heatmap): auditoria RBAC ao vivo
 * (API + PostgreSQL reais).
 *
 * Testa os 7 papéis relevantes (MASTER_ADMIN, SUPER_ADMIN, AUDITOR_ADMIN,
 * FINANCIAL_ADMIN, TENANT_ADMIN, MANAGER, FRANCHISEE) + DRIVER/PASSENGER
 * (a rota usa @AllowAnyAuthenticated()):
 *
 *   1) Sem ?tenantId= — papel Matriz deve ver a REDE (A + B); papel de
 *      franquia (TENANT_ADMIN/MANAGER/FRANCHISEE) deve ver só o PRÓPRIO
 *      tenant, nunca a rede.
 *   2) Com ?tenantId=<outro tenant> forçado — papel de franquia nunca deve
 *      enxergar o outro tenant (parâmetro ignorado, fail-closed).
 *   3) MANAGER e TENANT_ADMIN do mesmo tenant devem ter EXATAMENTE o mesmo
 *      resultado.
 *   4) DRIVER/PASSENGER (autenticados, tenant A) — conseguem chamar o
 *      endpoint (@AllowAnyAuthenticated())? Se sim, o resultado nunca pode
 *      vazar outro tenant nem a rede inteira.
 *
 * Rodar (a partir de backend/):
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-mapa-calor/rbac-seguranca.ts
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

const PW = 'GiaiSecHeat!2026';

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID();
  const B = randomUUID();
  const run = A.slice(0, 8);

  const ids = {
    master: randomUUID(),
    superAdmin: randomUUID(),
    auditor: randomUUID(),
    financial: randomUUID(),
    admA: randomUUID(),
    mgrA: randomUUID(),
    franqA: randomUUID(),
    driverA: randomUUID(),
    passUserA: randomUUID(),
  };
  const emails = Object.fromEntries(
    Object.keys(ids).map((k) => [k, `giaiheat-${k.toLowerCase()}-${run}@x.test`]),
  ) as Record<keyof typeof ids, string>;

  const seedUser = async (id: string, email: string, role: string, tenantId: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(
      `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
       VALUES ($1,$2,'GIAIHEAT',$3,$4,$5,'ATIVO',false,now(),now())`,
      [id, tenantId, email, h, role],
    );
  };

  // Papéis de plataforma (ADMIN_ROLES) exigem setup de MFA no primeiro login.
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

  const seedCorridas = async (tenantId: string, latBase: number, lngBase: number, n: number) => {
    const passId = randomUUID();
    const motId = randomUUID();
    await db.query(
      `INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
       VALUES ($1,$2,'GIAIHEAT Passageiro',$3,'ATIVO',now(),now())`,
      [passId, tenantId, `pax-${passId.slice(0, 8)}@x.test`],
    );
    await db.query(
      `INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
       VALUES ($1,$2,'GIAIHEAT Motorista',$3,'ATIVO',4.7,now(),now())`,
      [motId, tenantId, `mot-${motId.slice(0, 8)}@x.test`],
    );
    const statuses = ['FINALIZADA', 'FINALIZADA', 'CANCELADA', 'EM_ANDAMENTO', 'SOLICITADA'];
    for (let i = 0; i < n; i++) {
      const lat = latBase + i * 0.001;
      const lng = lngBase + i * 0.001;
      const status = statuses[i % statuses.length];
      const diasAtras = i % 10;
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,origem_lat,origem_lng,destino_endereco,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,'Origem GIAIHEAT',$6,$7,'Destino GIAIHEAT',now() - ($8 || ' days')::interval,now())`,
        [randomUUID(), tenantId, passId, motId, status, lat, lng, diasAtras],
      );
    }
    return { passId, motId };
  };

  try {
    // ═══════════════════════════ SETUP ═══════════════════════════
    await db.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
      [A, `GIAIHEAT-A-${run}`, `giaiheat-a-${run}`, `${A.slice(0, 6)}@x.test`, `GIAIHEAT-A-${run}`],
    );
    await db.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,$2,$3,'FRANQUIA',$4,'ATIVO',$5,'SP',now(),now())`,
      [B, `GIAIHEAT-B-${run}`, `giaiheat-b-${run}`, `${B.slice(0, 6)}@x.test`, `GIAIHEAT-B-${run}`],
    );

    await seedUser(ids.master, emails.master, 'MASTER_ADMIN', null);
    await seedUser(ids.superAdmin, emails.superAdmin, 'SUPER_ADMIN', null);
    await seedUser(ids.auditor, emails.auditor, 'AUDITOR_ADMIN', null);
    await seedUser(ids.financial, emails.financial, 'FINANCIAL_ADMIN', null);
    await seedUser(ids.admA, emails.admA, 'TENANT_ADMIN', A);
    await seedUser(ids.mgrA, emails.mgrA, 'MANAGER', A);
    await seedUser(ids.franqA, emails.franqA, 'FRANCHISEE', A);
    await seedUser(ids.driverA, emails.driverA, 'DRIVER', A);
    await seedUser(ids.passUserA, emails.passUserA, 'PASSENGER', A);

    // Coordenadas bem distintas por tenant (SP capital vs. litoral) para provar
    // que o `points` de um nunca aparece no resultado do outro.
    const seedA = await seedCorridas(A, -23.55, -46.63, 25); // SP capital
    const seedB = await seedCorridas(B, -24.0, -46.4, 22); // Santos (distinto)
    void seedA; void seedB;

    const tokens: Record<string, string | undefined> = {};
    for (const key of Object.keys(ids) as (keyof typeof ids)[]) {
      tokens[key] = await login(emails[key]);
    }
    R['setup: todos os 9 papéis logam com sucesso'] = Object.values(tokens).every(Boolean);
    if (!Object.values(tokens).every(Boolean)) throw new Error('login falhou para algum papel — abortando');

    const t = tokens as Record<keyof typeof ids, string>;

    // ═══════════════════ 1) PAPÉIS MATRIZ — SEM tenantId = REDE ═══════════════════

    for (const papel of ['master', 'superAdmin', 'auditor', 'financial'] as const) {
      const r = await get('/corridas/heatmap', t[papel]);
      const franquiaIds = (r.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
      R[`REDE ${papel}: sem tenantId, status 200`] = r.status === 200;
      R[`REDE ${papel}: sem tenantId, vê A e B (rede inteira)`] =
        franquiaIds.includes(A) && franquiaIds.includes(B);
    }

    // ═══════════════════ 2) PAPÉIS MATRIZ — COM tenantId=A filtra só A ═══════════════════

    for (const papel of ['master', 'superAdmin', 'auditor', 'financial'] as const) {
      const r = await get(`/corridas/heatmap?tenantId=${A}`, t[papel]);
      const franquiaIds = (r.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
      R[`FILTRO ${papel}: ?tenantId=A retorna só A (nunca B)`] =
        r.status === 200 && franquiaIds.includes(A) && !franquiaIds.includes(B);
    }

    // ═══════════════════ 3) PAPÉIS FRANQUIA (A) — sem tenantId = só o próprio ═══════════════════

    for (const papel of ['admA', 'mgrA', 'franqA'] as const) {
      const r = await get('/corridas/heatmap', t[papel]);
      const franquiaIds = (r.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
      R[`FRANQUIA ${papel}: sem tenantId, status 200`] = r.status === 200;
      R[`FRANQUIA ${papel}: sem tenantId, vê SÓ A (nunca B, nunca a rede)`] =
        franquiaIds.length === 1 && franquiaIds[0] === A;
    }

    // ═══════════════════ 4) PAPÉIS FRANQUIA (A) — ?tenantId=B forçado é IGNORADO ═══════════════════

    for (const papel of ['admA', 'mgrA', 'franqA'] as const) {
      const r = await get(`/corridas/heatmap?tenantId=${B}`, t[papel]);
      const franquiaIds = (r.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
      const pontosSaoDeA = (r.body?.data?.points ?? []).every(
        (p: any) => p.lat >= -23.6 && p.lat <= -23.5, // faixa de A; B está em -24.x
      );
      R[`IDOR FRANQUIA ${papel}: ?tenantId=B forçado NUNCA retorna B (fail-closed, só A)`] =
        r.status === 200 && franquiaIds.length === 1 && franquiaIds[0] === A;
      R[`IDOR FRANQUIA ${papel}: pontos crus (points) são todos de A, nunca de B`] = pontosSaoDeA;
    }

    // ═══════════════════ 5) MANAGER === TENANT_ADMIN (mesmo tenant, mesmo resultado) ═══════════════════

    const rAdmA = await get('/corridas/heatmap', t.admA);
    const rMgrA = await get('/corridas/heatmap', t.mgrA);
    R['PARIDADE: MANAGER A e TENANT_ADMIN A têm exatamente o mesmo totais'] =
      rAdmA.status === 200 && rMgrA.status === 200
      && JSON.stringify(rAdmA.body?.data?.totais) === JSON.stringify(rMgrA.body?.data?.totais);
    R['PARIDADE: MANAGER A e TENANT_ADMIN A têm exatamente o mesmo nº de pontos'] =
      (rAdmA.body?.data?.points ?? []).length === (rMgrA.body?.data?.points ?? []).length;

    // ═══════════════════ 6) DRIVER / PASSENGER — @AllowAnyAuthenticated() ═══════════════════

    const rDriverSemTenant = await get('/corridas/heatmap', t.driverA);
    const franquiasDriver = (rDriverSemTenant.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['DRIVER: consegue chamar GET /corridas/heatmap (@AllowAnyAuthenticated)'] = rDriverSemTenant.status === 200;
    R['DRIVER: sem tenantId, NUNCA vê a rede inteira (só o próprio tenant A)'] =
      franquiasDriver.length === 1 && franquiasDriver[0] === A;

    const rDriverTenantB = await get(`/corridas/heatmap?tenantId=${B}`, t.driverA);
    const franquiasDriverB = (rDriverTenantB.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['DRIVER: ?tenantId=B forçado é IGNORADO (fail-closed, só vê A)'] =
      rDriverTenantB.status === 200 && franquiasDriverB.length === 1 && franquiasDriverB[0] === A;

    const rPassSemTenant = await get('/corridas/heatmap', t.passUserA);
    const franquiasPass = (rPassSemTenant.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['PASSENGER: consegue chamar GET /corridas/heatmap (@AllowAnyAuthenticated)'] = rPassSemTenant.status === 200;
    R['PASSENGER: sem tenantId, NUNCA vê a rede inteira (só o próprio tenant A)'] =
      franquiasPass.length === 1 && franquiasPass[0] === A;

    const rPassTenantB = await get(`/corridas/heatmap?tenantId=${B}`, t.passUserA);
    const franquiasPassB = (rPassTenantB.body?.data?.franquias ?? []).map((f: any) => f.tenantId);
    R['PASSENGER: ?tenantId=B forçado é IGNORADO (fail-closed, só vê A)'] =
      rPassTenantB.status === 200 && franquiasPassB.length === 1 && franquiasPassB[0] === A;

    // Resultado do DRIVER/PASSENGER nunca inclui posição de terceiro identificável
    // além do agregado — ponto de verificação qualitativo: campos retornados não
    // incluem nomes/ids de passageiros/motoristas individuais, só contagens.
    const shapeOk = (data: any) =>
      Array.isArray(data?.points) &&
      data.points.every((p: any) => typeof p.lat === 'number' && typeof p.lng === 'number' && Object.keys(p).sort().join(',') === 'lat,lng,weight') &&
      Array.isArray(data?.franquias) &&
      data.franquias.every((f: any) => !('passageirosNomes' in f) && !('motoristasNomes' in f) && !('passageiroId' in f) && !('motoristaId' in f));
    R['DRIVER: resposta não expõe identidade de passageiro/motorista individual, só agregado'] = shapeOk(rDriverSemTenant.body?.data);
    R['PASSENGER: resposta não expõe identidade de passageiro/motorista individual, só agregado'] = shapeOk(rPassSemTenant.body?.data);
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
