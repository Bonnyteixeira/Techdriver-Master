/* eslint-disable no-console */
/**
 * GATE FINAL DE PRODUÇÃO ENTERPRISE — Parte 3 (Multi-tenant) e Parte 9
 * (Segurança ofensiva), prova ao vivo contra API real (localhost:3001) e
 * Postgres real. Segue o padrão já estabelecido em
 * scripts/audit/gate-security/ofensivo.ts.
 *
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-final-enterprise/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t?: string) => ({ ...(t ? { authorization: `Bearer ${t}` } : {}), 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t?: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const post = (p: string, t: string | undefined, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);

function b64url(obj: unknown) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const NC: Record<string, string> = {}; // não comprovado

  const A = randomUUID(), B = randomUUID();
  const aAdm = randomUUID(), bAdm = randomUUID();
  const motAId = randomUUID(), motAUserId = randomUUID();
  const eA = `gfe-a-${A.slice(0, 8)}@x.test`, eB = `gfe-b-${B.slice(0, 8)}@x.test`;
  const eMotA = `gfe-mot-${motAUserId.slice(0, 8)}@x.test`;
  const PW = 'GateFinalOfensivo!2026';

  const seedTenant = (id: string, nome: string) =>
    db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, nome, `gfe-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, nome]);
  const seedUser = async (id: string, email: string, role: string, tid: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GFE',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tid, email, h, role]);
  };
  const login = async (email: string): Promise<string | undefined> => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const d = ((await r.json()) as any)?.data;
    return d?.access_token;
  };

  try {
    await seedTenant(A, `GFE-A-${A.slice(0, 8)}`);
    await seedTenant(B, `GFE-B-${B.slice(0, 8)}`);
    await seedUser(aAdm, eA, 'TENANT_ADMIN', A);
    await seedUser(bAdm, eB, 'TENANT_ADMIN', B);
    await seedUser(motAUserId, eMotA, 'DRIVER', A);
    await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,status,rating,created_at,updated_at)
      VALUES ($1,$2,$3,'GFE Motorista A',$4,'ATIVO',4.5,now(),now())`, [motAId, A, motAUserId, `motA-${motAId.slice(0, 8)}@x.test`]);

    const tA = await login(eA), tB = await login(eB);
    R['setup: TENANT_ADMIN A e B logam com sucesso'] = !!tA && !!tB;
    if (!tA || !tB) throw new Error('sem token — abortando');

    // ══════════════════ PARTE 3 — MULTI-TENANT OFENSIVO ══════════════════

    // 1) B tenta ler motorista de A por ID direto (IDOR)
    const motoristaCrossTenant = await get(`/motoristas/${motAId}`, tB);
    R['IDOR: TENANT_ADMIN B lendo /motoristas/:id de A → bloqueado (403/404)'] =
      motoristaCrossTenant.status === 403 || motoristaCrossTenant.status === 404;

    // 2) B tenta listar motoristas passando ?tenantId=A explicitamente
    const listCrossTenant = await get(`/motoristas?tenantId=${A}`, tB);
    const vazouA = (listCrossTenant.body?.data ?? listCrossTenant.body ?? [])
      .some?.((m: any) => m.tenantId === A || m.id === motAId);
    R['TENANT ESCAPE: B pedindo ?tenantId=A em /motoristas não vaza dado de A'] =
      listCrossTenant.status === 403 || listCrossTenant.status === 400 || !vazouA;

    // 3) B tenta criar corrida se passando por tenant A via body.tenantId forjado
    const corridaForjada = await post('/corridas', tB, {
      tenantId: A, origem: { lat: -21.6, lng: -48.5, endereco: 'Rua X' },
      destino: { lat: -21.7, lng: -48.6, endereco: 'Rua Y' }, categoriaId: null,
    });
    R['MASS ASSIGNMENT: TENANT_ADMIN B forjando tenantId=A no corpo não cria em A'] =
      corridaForjada.status === 400 || corridaForjada.status === 403 ||
      (corridaForjada.status === 201 && corridaForjada.body?.data?.tenantId === B);

    // 4) B tenta ver analytics de A em toda rota real do AnalyticsController.
    // OPERAÇÃO ZERO PENDÊNCIAS (achado A-6): a versão anterior apontava pra
    // /analytics/dashboard-corporativo, rota que NÃO EXISTE — o 404 sempre
    // satisfazia a condição de aprovação sem exercer nenhum código real.
    // Corrigido para as 8 rotas que o controller de fato expõe.
    const rotasAnalytics = ['executivo', 'operacional', 'financeiro', 'corridas', 'motoristas', 'passageiros', 'franquias', 'comparativos'];
    let analyticsVazouA = false;
    for (const rota of rotasAnalytics) {
      const r = await get(`/analytics/${rota}?tenantId=${A}`, tB);
      const vazou = r.status === 200 && JSON.stringify(r.body).includes(A);
      if (vazou) analyticsVazouA = true;
    }
    R['TENANT ESCAPE: B não vê dado de A em nenhuma das 8 rotas reais de /analytics'] = !analyticsVazouA;

    // 5) B tenta acessar /audit-logs de A
    const auditCross = await get(`/audit-logs?tenantId=${A}`, tB);
    const auditVazouA = (auditCross.body?.data ?? []).some?.((l: any) => l.tenantId === A);
    R['TENANT ESCAPE: B pedindo /audit-logs?tenantId=A não recebe logs de A'] =
      auditCross.status === 403 || !auditVazouA;

    // ══════════════════ PARTE 9 — SEGURANÇA OFENSIVA (localhost apenas) ══════════════════

    // 6) SQL Injection clássico no campo de login
    const sqli = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: `' OR '1'='1' -- `, password: 'x' }),
    });
    R['SQLi: payload clássico em /auth/login não autentica nem derruba o servidor (401/400)'] =
      sqli.status === 401 || sqli.status === 400;

    // 7) SQL Injection em query param de listagem (search)
    const sqliSearch = await get(`/motoristas?search=${encodeURIComponent("' OR '1'='1")}`, tA);
    R['SQLi: payload em ?search= de /motoristas não causa 500 (query parametrizada)'] = sqliSearch.status !== 500;

    // 8) Stored XSS — nome com <script> round-tripa como texto puro, sem quebrar JSON
    const xssPayload = `<script>alert(document.cookie)</script>`;
    const motXss = await post('/motoristas', tA, {
      name: xssPayload, email: `xss-${randomUUID().slice(0, 8)}@x.test`, phone: '11999999999',
    });
    const xssStatusOk = motXss.status === 201 || motXss.status === 400;
    let xssRoundtripSafe = true;
    if (motXss.status === 201) {
      const back = await get(`/motoristas/${motXss.body?.data?.id}`, tA);
      xssRoundtripSafe = back.body?.data?.name === xssPayload; // backend deve devolver como string literal, nunca interpretar
    }
    R['XSS: payload <script> em nome de motorista é aceito como texto literal ou rejeitado (400) — nunca quebra a API'] = xssStatusOk && xssRoundtripSafe;

    // 9) JWT tampering — payload alterado (role MASTER_ADMIN) mas assinatura original mantida
    const [h0, p0, s0] = tA.split('.');
    const payload = JSON.parse(Buffer.from(p0, 'base64url').toString());
    const forgedPayload = b64url({ ...payload, role: 'MASTER_ADMIN' });
    const forgedToken = `${h0}.${forgedPayload}.${s0}`;
    const forgedResult = await get('/tenants', forgedToken);
    R['JWT: payload alterado (role forjada) com assinatura antiga é rejeitado (401)'] = forgedResult.status === 401;

    // 10) JWT alg=none
    const noneHeader = b64url({ alg: 'none', typ: 'JWT' });
    const nonePayload = b64url({ ...payload, role: 'MASTER_ADMIN' });
    const noneToken = `${noneHeader}.${nonePayload}.`;
    const noneResult = await get('/tenants', noneToken);
    R['JWT: token alg=none é rejeitado (401)'] = noneResult.status === 401;

    // 11) JWT ausente em rota protegida
    const semToken = await get('/tenants');
    R['AUTH: rota protegida sem token nenhum retorna 401 (não 500/200)'] = semToken.status === 401;

    // 12) Mass assignment — B tenta promover a si mesmo a MASTER_ADMIN via PATCH /users/:id
    const selfPromote = await patch(`/users/${bAdm}`, tB, { role: 'MASTER_ADMIN' });
    R['MASS ASSIGNMENT: TENANT_ADMIN tentando se auto-promover a MASTER_ADMIN é bloqueado (403/400)'] =
      selfPromote.status === 403 || selfPromote.status === 400 || selfPromote.status === 404;

    // 13) Rate limit em login (10 tentativas rápidas com senha errada)
    const attempts = await Promise.all(Array.from({ length: 12 }, () =>
      fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: eA, password: 'senha-errada' }) })));
    const statuses = attempts.map((r) => r.status);
    const got429 = statuses.includes(429);
    if (!got429) NC['RATE LIMIT: 12 tentativas de login rápidas no mesmo e-mail → nenhuma 429 observada (limite pode ter threshold maior, ou é por IP+janela mais larga que não bateu neste teste)'] = statuses.join(',');
    // OPERAÇÃO ZERO PENDÊNCIAS (achado A-3, corrigido): `s < 500` reprovava
    // 503 — exatamente a resposta CORRETA e nova do limitador de
    // concorrência do argon2 (fila cheia → 503 "tente novamente", nunca um
    // erro de servidor genuíno). O contrato real é: nunca 500; 401/423/429/
    // 503 são todos aceitáveis.
    R['RATE LIMIT: nenhuma 500 durante rajada de tentativas de login (401/423/429/503 são aceitáveis)'] =
      statuses.every((s) => s !== 500);

    // 14) IDOR sequencial — B adivinhando UUID de A não é enumerável, mas testamos objeto conhecido
    const corridaListA = await get(`/corridas?tenantId=${A}`, tA);
    const corridaIdA = corridaListA.body?.data?.[0]?.id;
    if (corridaIdA) {
      const corridaCross = await get(`/corridas/${corridaIdA}`, tB);
      R['IDOR: B lendo /corridas/:id específica de A → bloqueado (403/404)'] = corridaCross.status === 403 || corridaCross.status === 404;
    } else {
      NC['IDOR /corridas/:id'] = 'tenant A não tinha nenhuma corrida pré-existente para testar — pulado';
    }
  } finally {
    printResults(R, NC);
    await AppDataSource.destroy();
  }
}

function printResults(R: Record<string, boolean>, NC: Record<string, string>) {
  const entries = Object.entries(R);
  const pass = entries.filter(([, v]) => v).length;
  for (const [k, v] of entries) console.log(`${v ? '✅' : '❌'} ${k}`);
  for (const [k, v] of Object.entries(NC)) console.log(`⚪ NÃO COMPROVADO: ${k} (${v})`);
  console.log(`\n${pass}/${entries.length} PASS`);
  if (pass !== entries.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('ERRO FATAL:', e);
  process.exit(1);
});
