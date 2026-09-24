/* eslint-disable no-console */
/**
 * GATE 7.2 — Auditoria OFENSIVA do Portal Contábil B2B (API + Postgres reais).
 *
 * IDOR/BOLA · cross-tenant · cross-office · role/mass-assignment injection ·
 * enumeração · token pós-revogação · rotas operacionais (11/11) ·
 * AllowAnyAuthenticated não vira bypass.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate72/ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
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
  const adminAId = randomUUID(), adminBId = randomUUID();
  const joaoId = randomUUID(), carlosId = randomUUID();
  const eAdminA = `g72o-a-${A.slice(0, 8)}@x.test`, eAdminB = `g72o-b-${B.slice(0, 8)}@x.test`;
  const eJoao = `joao-o-${joaoId.slice(0, 8)}@abc.test`, eCarlos = `carlos-o-${carlosId.slice(0, 8)}@xyz.test`;
  const CNPJ_ABC = '11444777000161', CNPJ_XYZ = '22555888000199';
  const PW = 'G72Ofensivo!2026';
  const perm = { controladoria: { view: true }, documentos: { view: true, download: true }, solicitacoes: { view: true, create: true }, pacotes: { view: true, create: true }, exportacoes: { view: true, create: true, download: true }, auditoria: { view: true } };

  const seedTenant = async (id: string, nome: string) =>
    db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, nome, `g72o-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, `G72O-${id.slice(0, 8)}`]);
  const seedUser = async (id: string, email: string, role: string, tenantId: string | null) => {
    const hash = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G72O',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tenantId, email, hash, role]);
  };
  const login = async (email: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };
  const aceitar = async (token: string, tk: string) => post('/accounting/portal/convites/aceitar', tk, { token });

  try {
    await seedTenant(A, 'TechDriver Catanduva');
    await seedTenant(B, 'TechDriver Florianopolis');
    await seedUser(adminAId, eAdminA, 'TENANT_ADMIN', A);
    await seedUser(adminBId, eAdminB, 'TENANT_ADMIN', B);
    await seedUser(joaoId, eJoao, 'CONTADOR', null);
    await seedUser(carlosId, eCarlos, 'CONTADOR', null);
    const tA = await login(eAdminA), tB = await login(eAdminB), tJoao = await login(eJoao), tCarlos = await login(eCarlos);
    R['setup: admins + 2 contadores logam'] = !!tA && !!tB && !!tJoao && !!tCarlos;
    if (!tA || !tB || !tJoao || !tCarlos) throw new Error('sem token');

    // ABC↔A (João) e XYZ↔A (Carlos) — dois escritórios servindo a MESMA franquia
    const cJoao = await post(`/accounting/convites?tenantId=${A}`, tA, { cnpj: CNPJ_ABC, emailConvidado: eJoao, permissoes: perm });
    await aceitar(cJoao.body?.data?.token, tJoao);
    const cCarlos = await post(`/accounting/convites?tenantId=${A}`, tA, { cnpj: CNPJ_XYZ, emailConvidado: eCarlos, permissoes: perm });
    await aceitar(cCarlos.body?.data?.token, tCarlos);

    // João cria recursos em A
    const sol = await post(`/accounting/portal/solicitacoes?tenantId=${A}`, tJoao, { assunto: 'privado ABC', descricao: 'conteudo sensivel do escritorio ABC' });
    const pkg = await post(`/accounting/portal/pacotes?tenantId=${A}`, tJoao, { ano: 2026, mes: 7, regime: 'competencia' });
    const exp = await post(`/accounting/portal/exportacoes?tenantId=${A}`, tJoao, { modulo: 'dre', formato: 'CSV', filtros: { ano: 2026, mes: 7 } });
    const solId = sol.body?.data?.id, pkgId = pkg.body?.data?.id, expId = exp.body?.data?.id;
    R['setup: João criou solicitação/pacote/exportação em A'] = !!solId && !!pkgId && !!expId;

    // ── §37 CROSS-OFFICE — Carlos (XYZ, também atende A) tenta ler o de João (ABC) ──
    const xSol = await get(`/accounting/portal/solicitacoes/${solId}?tenantId=${A}`, tCarlos);
    R['§37: Carlos (XYZ) NÃO lê solicitação de ABC → 404'] = xSol.status === 404;
    const xSolList = await get(`/accounting/portal/solicitacoes?tenantId=${A}`, tCarlos);
    R['§37: listagem de solicitações de Carlos NÃO contém a de ABC'] = !(xSolList.body?.data ?? []).some((s: any) => s.id === solId);
    const xPkg = await get(`/accounting/portal/pacotes/${pkgId}?tenantId=${A}`, tCarlos);
    R['§37/§72: Carlos NÃO lê pacote de ABC → 404'] = xPkg.status === 404;
    const xExp = await get(`/accounting/portal/exportacoes/${expId}/download?tenantId=${A}`, tCarlos);
    R['§37/§42: Carlos NÃO baixa exportação de ABC → 404'] = xExp.status === 404;

    // ── §36 CROSS-TENANT — João pede B (sem vínculo) e UUID aleatório ──
    const bDre = await get(`/accounting/portal/controladoria/dre?tenantId=${B}&ano=2026&mes=7`, tJoao);
    R['§36: João → DRE de B (sem vínculo) → 403'] = bDre.status === 403;
    const rndDre = await get(`/accounting/portal/controladoria/dre?tenantId=${randomUUID()}&ano=2026&mes=7`, tJoao);
    R['§36: João → DRE de tenant aleatório → 403'] = rndDre.status === 403;
    // §71 — exportação declarando tenantId de B
    const bExp = await post(`/accounting/portal/exportacoes?tenantId=${B}`, tJoao, { modulo: 'dre', formato: 'CSV', filtros: { ano: 2026, mes: 7 } });
    R['§71: exportação com tenantId=B (sem vínculo) → 403'] = bExp.status === 403;

    // ── §34 ROLE INJECTION / §38 MASS ASSIGNMENT ──
    const inj1 = await post(`/accounting/portal/solicitacoes?tenantId=${A}`, tJoao, { assunto: 'x123', descricao: 'injecao de campos', role: 'MASTER_ADMIN', tenantId: B, status: 'COMPLETED', isAdmin: true, accountingFirmId: randomUUID() });
    R['§38: solicitação com campos extras (role/status/firmId) → 400 (forbidNonWhitelisted)'] = inj1.status === 400;
    const inj2 = await post(`/accounting/portal/convites/aceitar`, tJoao, { token: 'x'.repeat(48), role: 'MASTER_ADMIN', perfilAcesso: 'FINANCIAL_ADMIN' });
    R['§34: aceitar convite com role/perfilAcesso extras → 400'] = inj2.status === 400;
    const inj3 = await post(`/accounting/convites?tenantId=${A}`, tA, { cnpj: CNPJ_ABC, emailConvidado: eJoao, status: 'ACEITO', accountingFirmId: randomUUID(), tokenHash: 'forjado' });
    R['§38: criar convite com status/firmId/tokenHash forjados → 400'] = inj3.status === 400;

    // ── §68 ENUMERAÇÃO — IDs aleatórios não revelam existência ──
    const enumPkg = await get(`/accounting/portal/pacotes/${randomUUID()}?tenantId=${A}`, tJoao);
    const enumSol = await get(`/accounting/portal/solicitacoes/${randomUUID()}?tenantId=${A}`, tJoao);
    R['§68: pacote/solicitação inexistente → 404 (sem vazar detalhe)'] = enumPkg.status === 404 && enumSol.status === 404;

    // ── §65/§66 · CONTADOR barrado em 11 rotas operacionais ──
    const rotas: [string, string][] = [
      ['GET', '/controladoria/dre?ano=2026&mes=1&regime=competencia'],
      ['POST', '/controladoria/periodos/fechar'],
      ['PUT', '/controladoria/configuracoes'],
      ['GET', '/users'], ['POST', '/users'],
      ['GET', '/motoristas'], ['GET', '/payments'], ['GET', '/veiculos'],
      ['GET', '/hr/funcionarios'], ['POST', '/controladoria/lancamentos'],
      ['GET', '/accounting/escritorios'],
    ];
    let bloq = 0;
    for (const [m, p] of rotas) {
      const r = await fetch(`${API}${p}`, { method: m, headers: H(tJoao), body: m === 'GET' ? undefined : '{}' });
      const b = await r.json().catch(() => ({}));
      const vazio = r.status === 200 && Array.isArray((b as any)?.data) && (b as any).data.length === 0;
      if (r.status === 403 || r.status === 401 || vazio) bloq++;
      else console.log(`   ⚠️ CONTADOR alcançou ${m} ${p} → ${r.status}`);
    }
    R[`§65/§66: CONTADOR barrado/fail-closed em ${rotas.length}/${rotas.length} rotas operacionais`] = bloq === rotas.length;

    // ── §40 TOKEN PÓS-REVOGAÇÃO ──
    const [firmAbc] = await db.query(`SELECT id FROM accounting_firms WHERE regexp_replace(cnpj,'\\D','','g')=$1`, [CNPJ_ABC]);
    await post(`/accounting/escritorios/${firmAbc.id}/franquia/revogar`, tA, {});
    await new Promise((r) => setTimeout(r, 300));
    const posRev = await get(`/accounting/portal/controladoria/dre?tenantId=${A}&ano=2026&mes=7`, tJoao);
    R['§40: token de João (emitido antes) → 403 após revogação da relação'] = posRev.status === 403;
    const posRevPkg = await post(`/accounting/portal/pacotes?tenantId=${A}`, tJoao, { ano: 2026, mes: 7 });
    R['§40: gerar pacote em A após revogação → 403'] = posRevPkg.status === 403;
    // Carlos (XYZ) segue funcionando — a revogação de ABC não o afeta
    const carlosOk = await get(`/accounting/portal/controladoria/dre?tenantId=${A}&ano=2026&mes=7`, tCarlos);
    R['§29: revogar ABC↔A NÃO afeta XYZ↔A (Carlos segue 200)'] = carlosOk.status === 200;

    console.log(`\n${'═'.repeat(80)}\n  GATE 7.2 · PORTAL CONTÁBIL B2B — AUDITORIA OFENSIVA\n${'═'.repeat(80)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(80));
    console.log(`  ${all ? '🟢 SEM IDOR · SEM CROSS-TENANT · SEM CROSS-OFFICE · SEM INJEÇÃO · REVOGAÇÃO EFETIVA' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const t of [A, B]) {
      for (const tbl of ['accounting_exports', 'accounting_packages', 'accounting_requests', 'accounting_invites', 'accounting_user_grants', 'accounting_firm_tenants', 'audit_logs']) {
        await db.query(`DELETE FROM ${tbl} WHERE tenant_id=$1`, [t]).catch(() => {});
      }
    }
    await db.query(`DELETE FROM accounting_users WHERE user_id IN ($1,$2)`, [joaoId, carlosId]).catch(() => {});
    await db.query(`DELETE FROM accounting_firms WHERE regexp_replace(cnpj,'\\D','','g') IN ($1,$2)`, [CNPJ_ABC, CNPJ_XYZ]).catch(() => {});
    await db.query(`DELETE FROM users WHERE id IN ($1,$2,$3,$4)`, [joaoId, carlosId, adminAId, adminBId]).catch(() => {});
    for (const t of [A, B]) await db.query(`DELETE FROM tenants WHERE id=$1`, [t]).catch(() => {});
    console.log('[cleanup] cenário ofensivo Gate 7.2 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
