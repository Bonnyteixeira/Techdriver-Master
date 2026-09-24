/* eslint-disable no-console */
/**
 * GATE 7 — Auditoria ofensiva do módulo Contabilidade (relação franquia ↔
 * escritório de contabilidade). Contra API + PostgreSQL reais.
 *
 * Prova:
 *  CTB-001: login de escritório recebe Role.CONTADOR (não TENANT_ADMIN)
 *  CTB-002: perfilAcesso não aceita papel operacional cru (TENANT_ADMIN/FINANCIAL_ADMIN)
 *  §27/§53: CONTADOR barrado em Controladoria, Users, Motoristas, Financeiro…
 *  §9: CONTADOR barrado nas rotas de ESCRITA do próprio módulo (só leitura)
 *  §28: cross-tenant — contador de A não vê/baixa documento de B
 *  CTB-003/004/§11: revogar/desativar o escritório mata o acesso na hora
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate7/contabilidade-ofensivo.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const PWADMIN = 'G7Admin!2026';

async function login(email: string, password: string): Promise<string | null> {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const j: any = await r.json().catch(() => ({}));
  return j?.data?.access_token ?? j?.data?.accessToken ?? null;
}
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
async function status(method: string, path: string, token: string, body?: unknown): Promise<number> {
  const r = await fetch(`${API}${path}`, { method, headers: H(token), body: body ? JSON.stringify(body) : undefined });
  return r.status;
}
async function req(method: string, path: string, token: string, body?: unknown): Promise<{ status: number; body: any }> {
  const r = await fetch(`${API}${path}`, { method, headers: H(token), body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const results: Record<string, boolean> = {};
  const A = randomUUID(), B = randomUUID();
  const adminAId = randomUUID(), adminBId = randomUUID();
  const emailAdminA = `g7a-${A.slice(0, 8)}@x.test`, emailAdminB = `g7b-${B.slice(0, 8)}@x.test`;
  const contadorEmail = `g7ct-${A.slice(0, 8)}@x.test`;
  const created: string[] = [];

  const seedTenantAdmin = async (tid: string, uid: string, email: string) => {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [tid, `G7-${tid.slice(0, 6)}`, `g7-${tid.slice(0, 8)}`, email]);
    const hash = await argon2.hash(PWADMIN, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G7 Admin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
  };

  try {
    await seedTenantAdmin(A, adminAId, emailAdminA);
    await seedTenantAdmin(B, adminBId, emailAdminB);
    const tokenAdminA = await login(emailAdminA, PWADMIN);
    const tokenAdminB = await login(emailAdminB, PWADMIN);
    results['setup: TENANT_ADMIN de A e B logam'] = !!tokenAdminA && !!tokenAdminB;
    if (!tokenAdminA || !tokenAdminB) throw new Error('sem token admin');

    // ─── CTB-002 · perfilAcesso não aceita papel operacional cru ──────────
    const badPerfil = await status('POST', '/accounting/escritorios', tokenAdminA, {
      razaoSocial: 'X', nomeFantasia: 'X', cnpj: '11222333000181', telefoneComercial: '1', whatsapp: '1',
      emailPrincipal: 'x@x.test', logradouro: 'r', numero: '1', bairro: 'b', cidade: 'c', estado: 'SP',
      responsavelNome: 'r', responsavelCpf: '1', responsavelCrc: '1', responsavelTelefone: '1',
      responsavelWhatsapp: '1', responsavelEmail: 'r@x.test',
      possuiAcesso: true, emailAcesso: 'evil@x.test', login: 'evil', perfilAcesso: 'TENANT_ADMIN',
    });
    results['CTB-002: perfilAcesso="TENANT_ADMIN" rejeitado (400)'] = badPerfil === 400;
    const badPerfil2 = await status('POST', '/accounting/escritorios', tokenAdminA, {
      razaoSocial: 'X', nomeFantasia: 'X', cnpj: '11222333000181', telefoneComercial: '1', whatsapp: '1',
      emailPrincipal: 'x@x.test', logradouro: 'r', numero: '1', bairro: 'b', cidade: 'c', estado: 'SP',
      responsavelNome: 'r', responsavelCpf: '1', responsavelCrc: '1', responsavelTelefone: '1',
      responsavelWhatsapp: '1', responsavelEmail: 'r@x.test',
      possuiAcesso: true, emailAcesso: 'evil2@x.test', login: 'evil2', perfilAcesso: 'FINANCIAL_ADMIN',
    });
    results['CTB-002: perfilAcesso="FINANCIAL_ADMIN" rejeitado (400)'] = badPerfil2 === 400;

    // ─── cria o escritório de A COM acesso (perfil CONTADOR) ──────────────
    const createRes = await fetch(`${API}/accounting/escritorios`, {
      method: 'POST', headers: H(tokenAdminA),
      body: JSON.stringify({
        razaoSocial: 'Escritório XYZ', nomeFantasia: 'XYZ Contabilidade', cnpj: '11222333000181',
        telefoneComercial: '11999', whatsapp: '11999', emailPrincipal: 'xyz@cont.test',
        logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Catanduva', estado: 'SP',
        responsavelNome: 'João', responsavelCpf: '12345678900', responsavelCrc: 'SP-123',
        responsavelTelefone: '11888', responsavelWhatsapp: '11888', responsavelEmail: 'joao@cont.test',
        possuiAcesso: true, emailAcesso: contadorEmail, login: 'joao.xyz', perfilAcesso: 'CONTADOR',
        senhaManual: 'Contador!2026',
        permissoes: { contabilidade: { visualizar: true, exportar: true } },
      }),
    });
    const createJson: any = await createRes.json();
    const firmA = createJson?.data;
    if (firmA?.id) created.push(firmA.id);
    results['setup: escritório de A criado com acesso'] = createRes.status === 201 && !!firmA?.id;

    // ─── CTB-001 · o User criado tem role CONTADOR, não TENANT_ADMIN ──────
    const [urow] = await db.query(`SELECT role, tenant_id, status FROM users WHERE email = $1`, [contadorEmail]);
    results['CTB-001: login do escritório tem role=CONTADOR (não TENANT_ADMIN)'] = urow?.role === 'CONTADOR';
    // Gate 7.1 — modelo multi-franquia: o CONTADOR NÃO é escopado a tenant.
    // O acesso vem da relação (accounting_firm_tenants) + grant (accounting_user_grants).
    results['CTB-001 (7.1): login do escritório NÃO é escopado a tenant (tenant_id NULL)'] = urow?.tenant_id === null;
    const [relRow] = await db.query(
      `SELECT status FROM accounting_firm_tenants WHERE accounting_firm_id=$1 AND tenant_id=$2`, [firmA.id, A]);
    results['CTB-001 (7.1): relação escritório↔franquia A criada com status ATIVO'] = relRow?.status === 'ATIVO';
    const [grantRow] = await db.query(
      `SELECT g.id FROM accounting_user_grants g JOIN accounting_users u ON u.id=g.accounting_user_id
       WHERE u.email=$1 AND g.tenant_id=$2`, [contadorEmail, A]);
    results['CTB-001 (7.1): grant do usuário do escritório na franquia A criado'] = !!grantRow?.id;

    const tokenContador = await login(contadorEmail, 'Contador!2026');
    results['setup: contador loga'] = !!tokenContador;
    if (!tokenContador) throw new Error('sem token contador');

    // ─── §27/§53 · CONTADOR barrado FORA do módulo Contabilidade ─────────
    const foraDoModulo: [string, string, string][] = [
      ['POST', '/controladoria/periodos/fechar', 'fechar período contábil'],
      ['GET', '/controladoria/dre?ano=2026&mes=1&regime=competencia', 'ler DRE'],
      ['PUT', '/controladoria/configuracoes', 'alterar config fiscal'],
      ['GET', '/users', 'listar usuários'],
      ['POST', '/users', 'criar usuário'],
      ['GET', '/motoristas', 'listar motoristas'],
      ['GET', '/payments', 'listar pagamentos'],
      ['GET', '/veiculos', 'listar veículos'],
      ['GET', '/corridas', 'listar corridas'],
      ['GET', '/hr/funcionarios', 'listar funcionários (RH)'],
      ['POST', '/controladoria/lancamentos', 'criar lançamento financeiro'],
    ];
    let bloqueados = 0;
    for (const [m, p, desc] of foraDoModulo) {
      const { status: s, body } = await req(m, p, tokenContador, m === 'POST' || m === 'PUT' ? {} : undefined);
      // /corridas é @AllowAnyAuthenticated: nunca 403 por papel, mas o service
      // faz fail-closed — CONTADOR sem tenant recebe 200 com lista VAZIA.
      const listaVazia = s === 200 && Array.isArray(body?.data) && body.data.length === 0;
      const ok = s === 403 || s === 401 || listaVazia;
      if (ok) bloqueados++;
      else console.log(`   ⚠️  CONTADOR conseguiu ${m} ${p} (${desc}) → HTTP ${s} · itens=${JSON.stringify(body?.data)?.slice(0, 80)}`);
    }
    results[`§27/§53: CONTADOR barrado (403/401) ou fail-closed vazio em ${foraDoModulo.length}/${foraDoModulo.length} rotas fora do módulo`] = bloqueados === foraDoModulo.length;

    // ─── §9 (7.1) · CONTADOR NÃO acessa /accounting/* — é portal-only ─────
    // O escritório de contabilidade só existe em /accounting/portal/*. As rotas
    // /accounting/* são a API de GESTÃO da Matriz/Franquia sobre o escritório.
    const leEscritorios = await status('GET', '/accounting/escritorios', tokenContador);
    const leDocumentos = await status('GET', '/accounting/documentos', tokenContador);
    const leFolha = await status('GET', '/accounting/folha-pagamento', tokenContador);
    results['§9 (7.1): CONTADOR 403 em GET /accounting/escritorios, /documentos, /folha-pagamento'] =
      leEscritorios === 403 && leDocumentos === 403 && leFolha === 403;

    const escreveEscritorio = await status('POST', '/accounting/escritorios', tokenContador, { razaoSocial: 'x' });
    const escreveDoc = await status('POST', '/accounting/documentos', tokenContador, { nome: 'x' });
    const resetSenha = await status('POST', `/accounting/escritorios/${firmA.id}/resetar-senha`, tokenContador);
    const escreveFolha = await status('POST', '/accounting/folha-pagamento', tokenContador, { funcionarioId: randomUUID() });
    results['§9 (7.1): CONTADOR 403 em toda ESCRITA de /accounting/*'] =
      escreveEscritorio === 403 && escreveDoc === 403 && resetSenha === 403 && escreveFolha === 403;

    // ─── §10 (7.1) · CONTADOR entra no PORTAL (rota própria) ─────────────
    const portalFranquias = await req('GET', '/accounting/portal/franquias', tokenContador);
    results['§10 (7.1): CONTADOR acessa GET /accounting/portal/franquias (200) e vê a franquia A'] =
      portalFranquias.status === 200 &&
      (portalFranquias.body?.data ?? []).some((f: any) => f.tenantId === A);

    // ─── §28 (7.1) · cross-tenant via PORTAL — documento de B ────────────
    const bDocId = randomUUID();
    await db.query(`INSERT INTO accounting_documents (id,tenant_id,nome,categoria,arquivo,tipo_arquivo,tamanho_bytes,autor,franquia_nome,status,created_at)
      VALUES ($1,$2,'segredo-de-B','fiscal','data:text/plain;base64,U0VDUkVU','txt',6,'admB','G7-B','ENVIADO',now())`, [bDocId, B]);
    // pedir doc de B declarando tenantId=B → sem relação com B → 403
    const verDocBcomB = await status('GET', `/accounting/portal/documentos/${bDocId}/download?tenantId=${B}`, tokenContador);
    results['§28 (7.1): baixar doc de B via portal (tenantId=B, sem relação) → 403'] = verDocBcomB === 403;
    // pedir doc de B declarando tenantId=A (relação válida) → nunca entrega:
    // 403 (grant deste escritório não tem documentos.download) ou 404 (doc não é de A).
    const verDocBcomA = await status('GET', `/accounting/portal/documentos/${bDocId}/download?tenantId=${A}`, tokenContador);
    results['§28 (7.1): doc de B pedido com tenantId=A → 403/404 (nunca entrega o binário)'] = verDocBcomA === 403 || verDocBcomA === 404;
    // a listagem do portal na franquia A não traz o doc de B
    const listA = await req('GET', `/accounting/portal/documentos?tenantId=${A}`, tokenContador);
    const vazouB = JSON.stringify(listA.body?.data ?? []).includes('segredo-de-B');
    results['§28 (7.1): listagem do portal (franquia A) NÃO contém documento de B'] = !vazouB;
    // e a listagem não traz o base64 (CTB-006)
    const traiBase64 = JSON.stringify(listA.body?.data ?? []).includes('data:');
    results['CTB-006: listagem de documentos NÃO devolve o binário base64'] = !traiBase64;

    // ─── CTB-004 (7.1) · SUSPENDER a relação escritório↔A mata o portal ──
    await status('POST', `/accounting/escritorios/${firmA.id}/franquia/suspender`, tokenAdminA, { tenantId: A });
    await new Promise((r) => setTimeout(r, 300));
    const [relSusp] = await db.query(
      `SELECT status FROM accounting_firm_tenants WHERE accounting_firm_id=$1 AND tenant_id=$2`, [firmA.id, A]);
    results['CTB-004 (7.1): POST franquia/suspender → relação A = SUSPENSO'] = relSusp?.status === 'SUSPENSO';
    const portalAposSusp = await status('GET', `/accounting/portal/controladoria/dre?tenantId=${A}&ano=2026&mes=1`, tokenContador);
    results['CTB-004 (7.1): portal da franquia A → 403 enquanto SUSPENSO'] = portalAposSusp === 403;
    const [uStillA] = await db.query(`SELECT status FROM users WHERE email = $1`, [contadorEmail]);
    results['CTB-004 (7.1): o login do CONTADOR continua ATIVO (suspender relação ≠ desativar usuário)'] = uStillA?.status === 'ATIVO';
    // reativar a relação restabelece o portal
    await status('POST', `/accounting/escritorios/${firmA.id}/ativar`, tokenAdminA, { tenantId: A });
    await new Promise((r) => setTimeout(r, 300));
    const portalAposReativar = await status('GET', `/accounting/portal/franquias`, tokenContador);
    results['CTB-004 (7.1): reativar a relação restabelece o portal (200)'] = portalAposReativar === 200;

    // ─── CTB-003 (7.1) · "remover" = revogar a relação; login sobrevive ──
    await status('DELETE', `/accounting/escritorios/${firmA.id}`, tokenAdminA, { tenantId: A });
    await new Promise((r) => setTimeout(r, 300));
    const [relRev] = await db.query(
      `SELECT status, revogado_em FROM accounting_firm_tenants WHERE accounting_firm_id=$1 AND tenant_id=$2`, [firmA.id, A]);
    const [urow2] = await db.query(`SELECT status FROM users WHERE email = $1`, [contadorEmail]);
    results['CTB-003 (7.1): DELETE → relação A = REVOGADO (linha preservada, revogado_em setado)'] =
      relRev?.status === 'REVOGADO' && !!relRev?.revogado_em;
    results['CTB-003 (7.1): DELETE NÃO destrói o login do CONTADOR (segue ATIVO — atende outras franquias)'] =
      urow2?.status === 'ATIVO';
    const portalAposRevogar = await req('GET', `/accounting/portal/franquias`, tokenContador);
    const vePosRevogar = (portalAposRevogar.body?.data ?? []).some((f: any) => f.tenantId === A);
    results['CTB-003 (7.1): franquia A some do portal do CONTADOR após revogação'] =
      portalAposRevogar.status === 200 && !vePosRevogar;
    const dreAposRevogar = await status('GET', `/accounting/portal/controladoria/dre?tenantId=${A}&ano=2026&mes=1`, tokenContador);
    results['CTB-003 (7.1): DRE da franquia A → 403 após revogação'] = dreAposRevogar === 403;

    console.log(`\n${'═'.repeat(74)}\n  GATE 7 · CONTABILIDADE — AUDITORIA OFENSIVA\n${'═'.repeat(74)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(74));
    console.log(`  ${all ? '🟢 GATE 7 — RELAÇÃO FRANQUIA ↔ ESCRITÓRIO SEGURA E ISOLADA' : '❌ FALHA — ver acima'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    // GATE 7.1/7.2 — createFirm agora cria accounting_users + grants + relação;
    // limpar tudo (o login do CONTADOR é global, sem tenant_id — some pelo email).
    await db.query(`DELETE FROM accounting_user_grants g USING accounting_users u
      WHERE g.accounting_user_id = u.id AND u.email = $1`, [contadorEmail]).catch(() => {});
    await db.query(`DELETE FROM accounting_users WHERE email = $1`, [contadorEmail]).catch(() => {});
    await db.query(`DELETE FROM users WHERE email = $1`, [contadorEmail]).catch(() => {});
    for (const id of created) await db.query(`DELETE FROM accounting_firm_tenants WHERE accounting_firm_id=$1`, [id]).catch(() => {});
    for (const id of created) await db.query(`DELETE FROM accounting_firms WHERE id=$1`, [id]).catch(() => {});
    for (const t of [A, B]) {
      await db.query(`DELETE FROM accounting_documents WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_firm_tenants WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_user_grants WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_firms WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM audit_logs WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM users WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM tenants WHERE id=$1`, [t]).catch(() => {});
    }
    console.log('[cleanup] cenário Gate 7 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
