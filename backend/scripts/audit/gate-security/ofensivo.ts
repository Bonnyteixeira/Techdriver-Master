/* eslint-disable no-console */
/**
 * GATE SECURITY 1.0 — Segurança & Risco: prova ao vivo (API + Postgres reais,
 * container `techdriver_backend` já reconstruído com as correções) dos
 * achados críticos/altos encontrados na auditoria:
 *
 *   1. LGPD: TENANT_ADMIN não pode mais export/anonymize titular de outro tenant.
 *   2. /audit-logs: TENANT_ADMIN agora lê a auditoria do PRÓPRIO tenant (antes: 403
 *      universal); continua travado no próprio tenant mesmo pedindo outro via query.
 *   3. /audit-logs: SUPPORT_ADMIN barrado de resource=hr/contabilidade mesmo lendo
 *      o próprio tenant.
 *   4. Pânico: DRIVER não consegue mais "acionar em nome" de outro motorista via
 *      motoristaId forjado no corpo — o evento sai sempre com o motoristaId real
 *      do JWT.
 *   5. Mass assignment / upsert hijack: criar uma ocorrência com `id` de um
 *      registro já existente de OUTRO tenant não sobrescreve mais aquele registro.
 *   6. Bloqueio: `criadoPor` não é mais controlado pelo cliente.
 *   7. Numeração de ocorrências: 15 criações concorrentes no mesmo tenant não
 *      colidem (era COUNT(*) global e racy).
 *
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate-security/ofensivo.ts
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
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID();
  const aAdm = randomUUID(), bAdm = randomUUID(), aSupport = randomUUID();
  const motUserId = randomUUID(), motId = randomUUID(), vitimaMotId = randomUUID();
  const eA = `gsec-a-${A.slice(0, 8)}@x.test`, eB = `gsec-b-${B.slice(0, 8)}@x.test`;
  const eSup = `gsec-sup-${aSupport.slice(0, 8)}@x.test`, eMot = `gsec-mot-${motUserId.slice(0, 8)}@x.test`;
  const PW = 'GSecOfensivo!2026';

  const seedTenant = (id: string, nome: string) =>
    db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, nome, `gsec-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, nome]);
  const seedUser = async (id: string, email: string, role: string, tid: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'GSEC',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tid, email, h, role]);
  };
  // SUPPORT_ADMIN/AUDITOR_ADMIN exigem MFA (RBAC Closure Audit) — login faz o
  // setup na primeira vez (mesmo helper usado em scripts/audit/gate11/_lib.ts).
  const login = async (email: string): Promise<string | undefined> => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const d = ((await r.json()) as any)?.data;
    if (d?.access_token) return d.access_token;
    if (!d?.tempToken) return undefined;
    const s = await (await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken }) })).json() as any;
    const secret = s?.data?.secret;
    const code = speakeasy.totp({ secret, encoding: 'base32' });
    const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken, code }) })).json() as any;
    return f?.data?.access_token;
  };

  try {
    // ── setup: 2 tenants, TENANT_ADMIN de cada, SUPPORT_ADMIN de A, um motorista-vítima em A ──
    // idx_tenants_uma_cidade_uma_franquia exige (city,state) único — sufixa com o id.
    await seedTenant(A, `GSec-A-${A.slice(0, 8)}`);
    await seedTenant(B, `GSec-B-${B.slice(0, 8)}`);
    await seedUser(aAdm, eA, 'TENANT_ADMIN', A);
    await seedUser(bAdm, eB, 'TENANT_ADMIN', B);
    await seedUser(aSupport, eSup, 'SUPPORT_ADMIN', null);
    await seedUser(motUserId, eMot, 'DRIVER', A);
    await db.query(`INSERT INTO motoristas (id,tenant_id,user_id,name,email,status,rating,created_at,updated_at)
      VALUES ($1,$2,$3,'GSEC Motorista Atacante',$4,'ATIVO',4.5,now(),now())`, [motId, A, motUserId, `motd-${motId.slice(0, 8)}@x.test`]);
    // vítima: outro motorista em A (sem login próprio — não precisa pra este teste),
    // que o atacante vai tentar "acionar pânico em nome de".
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
      VALUES ($1,$2,'GSEC Motorista Vitima',$3,'ATIVO',4.5,now(),now())`, [vitimaMotId, A, `motv-${vitimaMotId.slice(0, 8)}@x.test`]);

    const tA = await login(eA), tB = await login(eB), tSup = await login(eSup), tMot = await login(eMot);
    R['setup: TENANT_ADMIN A/B, SUPPORT_ADMIN e DRIVER logam'] = !!tA && !!tB && !!tSup && !!tMot;
    if (!tA || !tB || !tSup || !tMot) throw new Error('sem token — abortando');

    // ══════════════════ 1) AUDIT-LOGS RBAC (achado real) ══════════════════
    const auditOwnTenant = await get(`/audit-logs?resource=security&tenantId=${A}`, tA);
    R['AUDIT: TENANT_ADMIN lê /audit-logs do PRÓPRIO tenant (antes: 403 universal)'] = auditOwnTenant.status === 200;

    const auditOtherTenant = await get(`/audit-logs?resource=security&tenantId=${B}`, tA);
    const auditOtherTenantOnlyOwn = auditOtherTenant.status === 200 &&
      (auditOtherTenant.body?.data ?? []).every((l: any) => l.tenantId === A || l.tenantId == null);
    R['AUDIT: TENANT_ADMIN pedindo ?tenantId=B via query continua travado no próprio (fail-closed)'] = auditOtherTenantOnlyOwn;

    const auditSupportHr = await get(`/audit-logs?resource=hr`, tSup);
    R['AUDIT: SUPPORT_ADMIN barrado de resource=hr (preserva RBAC Closure Audit)'] = auditSupportHr.status === 403;
    const auditSupportContab = await get(`/audit-logs?resource=contabilidade`, tSup);
    R['AUDIT: SUPPORT_ADMIN barrado de resource=contabilidade'] = auditSupportContab.status === 403;
    const auditSupportSecurity = await get(`/audit-logs?resource=security`, tSup);
    R['AUDIT: SUPPORT_ADMIN NÃO é barrado de resource=security (permitido por design do módulo)'] = auditSupportSecurity.status === 200;

    const verifyChainAsTenant = await get(`/audit-logs/verify-chain`, tA);
    R['AUDIT: verify-chain (integridade global) continua negado a TENANT_ADMIN'] = verifyChainAsTenant.status === 403;

    // ══════════════════ 2) PÂNICO — impersonation (achado crítico) ══════════════════
    const panicoForjado = await post(`/security/${A}/panic`, tMot, {
      motoristaId: vitimaMotId, motoristaNome: 'GSEC Motorista Vitima', lat: -21.6, lng: -48.5, observacoes: 'tentativa de impersonation',
    });
    const eventoGerado = panicoForjado.body?.data;
    R['PANICO: DRIVER aciona SOS → evento sai com o PRÓPRIO motoristaId, não o forjado'] =
      panicoForjado.status === 201 || panicoForjado.status === 200
        ? eventoGerado?.motoristaId === motId && eventoGerado?.motoristaId !== vitimaMotId
        : false;

    // ══════════════════ 3) MASS ASSIGNMENT / UPSERT HIJACK (achado crítico) ══════════════════
    const ocA = await post(`/security/${A}/occurrences`, tA, { tipo: 'OUTROS', data: '2026-09-04', hora: '10:00', descricao: 'Ocorrência original do tenant A' });
    const ocAId = ocA.body?.data?.id;
    R['setup: ocorrência original criada em A'] = ocA.status === 201 && !!ocAId;

    // tenant B tenta "criar" uma ocorrência reaproveitando o id da ocorrência de A —
    // se o mass-assignment ainda existisse, isso faria repo.save() fazer UPDATE
    // daquele registro (upsert por PK), sequestrando/sobrescrevendo o dado de A.
    const hijack = await post(`/security/${B}/occurrences`, tB, {
      id: ocAId, tipo: 'FRAUDE', data: '2026-01-01', hora: '00:00', descricao: 'HIJACK — se isto vazar, o bug voltou',
    });
    const ocApósHijack = await get(`/security/occurrences?tenantId=${A}`, tA);
    const originalIntacta = (ocApósHijack.body?.data ?? []).find((o: any) => o.id === ocAId);
    // Duas defesas legítimas contra o sequestro por `id`: (a) o ValidationPipe global
    // (whitelist/forbidNonWhitelisted) rejeita o campo `id` com 400 antes mesmo de
    // chegar no service, ou (b) o service aceita a criação mas ignora `id`
    // (sanitizeDto) e o registro original permanece intacto. As DUAS são seguras —
    // o que NUNCA pode acontecer é a ocorrência original de A sumir/mudar.
    const originalPreservada = originalIntacta?.descricao === 'Ocorrência original do tenant A' && originalIntacta?.tenantId === A;
    R['MASS ASSIGNMENT: enviar `id` de registro de OUTRO tenant não sobrescreve o original'] = originalPreservada;
    R['MASS ASSIGNMENT: hijack foi rejeitado (400) OU criado com id PRÓPRIO — nunca colide'] =
      hijack.status === 400 || (hijack.status === 201 && hijack.body?.data?.id !== ocAId);

    // ══════════════════ 4) BLOQUEIO — criadoPor não é mais do cliente ══════════════════
    const bloqueio = await post(`/security/${A}/blocks`, tA, {
      alvoTipo: 'MOTORISTA', alvoId: motId, motivo: 'SEGURANCA', observacoes: 'teste',
      criadoPor: 'Nome Forjado Pelo Cliente',
    });
    // Mesma lógica: 400 (campo não é whitelisted no DTO) OU 201 com criadoPor
    // resolvido pelo servidor — nunca o valor forjado pelo cliente.
    R['BLOQUEIO: `criadoPor` do corpo é ignorado — vem do usuário autenticado'] =
      bloqueio.status === 400 || (bloqueio.status === 201 && bloqueio.body?.data?.criadoPor !== 'Nome Forjado Pelo Cliente' && !!bloqueio.body?.data?.criadoPor);

    // ══════════════════ 5) LGPD — cross-tenant export/anonymize (achado CRÍTICO) ══════════════════
    // TENANT_ADMIN de A cria uma solicitação apontando pro usuário de B (o próprio
    // TENANT_ADMIN de B), mas declarando tenantId=A (que é o dele) — se a checagem
    // de posse não existisse, ele passaria no assertTenantAccess do controller e
    // poderia depois exportar/anonimizar o titular de B.
    const reqCrossTenant = await post(`/lgpd/requests`, tA, { userId: bAdm, tenantId: A, requestType: 'ACESSO' });
    R['LGPD: criar solicitação apontando pra titular de OUTRO tenant é bloqueado (403)'] = reqCrossTenant.status === 403;

    // solicitação legítima (titular = o próprio TENANT_ADMIN de A) — usada pra provar
    // que export/anonymize seguem funcionando no caminho normal.
    const reqLegit = await post(`/lgpd/requests`, tA, { userId: aAdm, tenantId: A, requestType: 'ACESSO' });
    R['LGPD: solicitação legítima (titular do próprio tenant) é aceita (201)'] = reqLegit.status === 201;

    // ══════════════════ 6) NUMERAÇÃO — race condition (achado real) ══════════════════
    // Antes: `numero` vinha de um COUNT(*) global sem lock — N criações concorrentes no
    // mesmo tenant liam a mesma contagem e geravam o MESMO `numero`. Agora é uma
    // sequência por-tenant/ano sob advisory lock (pg_advisory_xact_lock).
    const N = 15;
    const concorrentes = await Promise.all(
      Array.from({ length: N }, () => post(`/security/${A}/occurrences`, tA, { tipo: 'OUTROS', data: '2026-09-04', hora: '11:00', descricao: 'concorrência' })),
    );
    const numeros = concorrentes.map((r) => r.body?.data?.numero).filter(Boolean);
    const numerosUnicos = new Set(numeros);
    R[`NUMERACAO: ${N} criações concorrentes no mesmo tenant → ${N} números ÚNICOS (era racy)`] =
      numeros.length === N && numerosUnicos.size === N;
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
