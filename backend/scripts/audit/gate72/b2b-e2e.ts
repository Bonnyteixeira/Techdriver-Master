/* eslint-disable no-console */
/**
 * GATE 7.2 — Portal Contábil B2B: E2E ponta a ponta contra API + Postgres reais.
 *
 * Convite → aceite → contexto de franquia → DRE oficial (reconciliação R$ 0,00)
 * → solicitação → pacote contábil (versão + hash + integridade) → exportação
 * (idempotência) → auditoria → revogação isolada por franquia.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate72/b2b-e2e.ts
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { ControladoriaLancamento } from '../../../src/controladoria/entities/controladoria-lancamento.entity';
import { Setting } from '../../../src/settings/entities/setting.entity';
import { ControladoriaAggregationService } from '../../../src/controladoria/controladoria-aggregation.service';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const ANO = 2026, MES = 7;
const near = (a: number, b: number, t = 0.02) => Math.abs(Number(a) - Number(b)) <= t;
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const del = (p: string, t: string) => fetch(`${API}${p}`, { method: 'DELETE', headers: H(t) }).then(j);

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const agg = new ControladoriaAggregationService(
    AppDataSource.getRepository(ControladoriaLancamento), AppDataSource.getRepository(Setting));
  const R: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID(), C = randomUUID();
  const adminAId = randomUUID(), adminBId = randomUUID();
  const joaoId = randomUUID();
  const emailAdminA = `g72a-${A.slice(0, 8)}@x.test`, emailAdminB = `g72b-${B.slice(0, 8)}@x.test`;
  const emailJoao = `joao-${joaoId.slice(0, 8)}@abc-cont.test`;
  const CNPJ_ABC = '11444777000161';
  const PWADMIN = 'G72Admin!2026', PWJOAO = 'Joao!G72_2026';
  const permCheias = { controladoria: { view: true }, documentos: { view: true, download: true }, solicitacoes: { view: true, create: true }, pacotes: { view: true, create: true }, exportacoes: { view: true, create: true, download: true }, auditoria: { view: true } };

  const seedTenant = async (id: string, nome: string, comissao: number) => {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, nome, `g72-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, `G72-${id.slice(0, 8)}`]);
    if (comissao > 0) {
      const wid = randomUUID();
      await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, id, id]);
      await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
        VALUES ($1,$2,$3,'COMISSAO',$4,$4,'CONCLUIDO',$5,'seed',$6)`, [randomUUID(), wid, id, comissao, randomUUID(), `${ANO}-0${MES}-10 12:00:00`]);
    }
  };
  const seedAdmin = async (tid: string, uid: string, email: string) => {
    const hash = await argon2.hash(PWADMIN, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G72 Admin',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [uid, tid, email, hash]);
  };
  const login = async (email: string, senha: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: senha }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };

  try {
    await seedTenant(A, 'TechDriver Catanduva', 12345.67);
    await seedTenant(B, 'TechDriver Florianopolis', 8000);
    await seedTenant(C, 'TechDriver Campinas', 5000);
    await seedAdmin(A, adminAId, emailAdminA);
    await seedAdmin(B, adminBId, emailAdminB);
    const hashJoao = await argon2.hash(PWJOAO, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,'Joao Contador',$2,$3,'CONTADOR','ATIVO',false,now(),now())`, [joaoId, emailJoao, hashJoao]);

    const tA = await login(emailAdminA, PWADMIN);
    const tB = await login(emailAdminB, PWADMIN);
    const tJoao = await login(emailJoao, PWJOAO);
    R['setup: admins A/B + João (CONTADOR) logam'] = !!tA && !!tB && !!tJoao;
    if (!tA || !tB || !tJoao) throw new Error('sem token');

    // ── §8 · CONVITE (franquia A convida ABC) ────────────────────────────
    const conv = await post(`/accounting/convites?tenantId=${A}`, tA, { cnpj: CNPJ_ABC, emailConvidado: emailJoao, razaoSocial: 'ABC Contabilidade', permissoes: permCheias });
    const token = conv.body?.data?.token;
    R['§8: franquia A cria convite → recebe token cru'] = conv.status === 201 && typeof token === 'string' && token.length > 20;

    // ── §9 · CONVITE DUPLICADO (mesma franquia, mesmo CNPJ) ──────────────
    const conv2 = await post(`/accounting/convites?tenantId=${A}`, tA, { cnpj: CNPJ_ABC, emailConvidado: emailJoao });
    R['§9: convite duplicado (mesmo CNPJ+franquia pendente) → 400'] = conv2.status === 400 || conv2.status === 409;

    // ── preview + §10 ACEITE ────────────────────────────────────────────
    const prev = await get(`/accounting/portal/convites/${token}`, tJoao);
    R['preview do convite mostra a franquia A'] = prev.status === 200 && prev.body?.data?.franquia === 'TechDriver Catanduva';
    const aceite = await post(`/accounting/portal/convites/aceitar`, tJoao, { token, razaoSocial: 'ABC Contabilidade LTDA' });
    R['§10: aceite → relação ATIVO + grant criados'] = aceite.status === 201 && aceite.body?.data?.tenantId === A;

    const [firmRow] = await db.query(`SELECT id FROM accounting_firms WHERE regexp_replace(cnpj,'\\D','','g') = $1`, [CNPJ_ABC]);
    const firmId = firmRow?.id;
    const [relRow] = await db.query(`SELECT status FROM accounting_firm_tenants WHERE accounting_firm_id=$1 AND tenant_id=$2`, [firmId, A]);
    R['§10: accounting_firm_tenants(A) = ATIVO'] = relRow?.status === 'ATIVO';
    const [inv] = await db.query(`SELECT status, aceito_em FROM accounting_invites WHERE token_hash = encode(digest($1,'sha256'),'hex')`, [token]);
    R['§10: convite marcado ACEITO com data'] = inv?.status === 'ACEITO' && !!inv?.aceito_em;

    // aceite duplicado do MESMO token → rejeitado
    const aceite2 = await post(`/accounting/portal/convites/aceitar`, tJoao, { token });
    R['§10: reaceitar o mesmo convite → 400'] = aceite2.status === 400;

    // ── §7 · CONTEXTO / Minhas Franquias ────────────────────────────────
    const fr = await get('/accounting/portal/franquias', tJoao);
    R['§6/§7: Minhas Franquias lista a franquia A'] = fr.status === 200 && (fr.body?.data ?? []).some((f: any) => f.tenantId === A);
    R['§6: Minhas Franquias NÃO lista B nem C (sem vínculo)'] = !JSON.stringify(fr.body).includes(B) && !JSON.stringify(fr.body).includes(C);

    // ── §24/§25 · DRE oficial + reconciliação ───────────────────────────
    const dreP = await get(`/accounting/portal/controladoria/dre?tenantId=${A}&ano=${ANO}&mes=${MES}`, tJoao);
    const dreO = await agg.dreTenant(A, ANO, MES, 'competencia');
    R['§24: DRE do Portal == Controladoria oficial'] = dreP.status === 200 && near(dreP.body?.data?.receitaBruta, dreO.receitaBruta) && near(dreP.body?.data?.resultadoOperacional, dreO.resultadoOperacional);
    const reco = await get(`/accounting/portal/controladoria/reconciliacao?tenantId=${A}&ano=${ANO}&mes=${MES}`, tJoao);
    R['§25: reconciliação Portal × Controladoria = R$ 0,00'] = reco.status === 200 && reco.body?.data?.ok === true;

    // ── §28 · períodos ─────────────────────────────────────────────────
    const per = await get(`/accounting/portal/periodos?tenantId=${A}`, tJoao);
    R['§28: períodos consultáveis pelo portal'] = per.status === 200 && Array.isArray(per.body?.data);

    // ── §11/§12 · SOLICITAÇÕES ─────────────────────────────────────────
    const sol = await post(`/accounting/portal/solicitacoes?tenantId=${A}`, tJoao, { assunto: 'Extrato de despesas 07/2026', descricao: 'Preciso do detalhamento das despesas manuais do período.', periodo: '2026-07', prioridade: 'ALTA' });
    const solId = sol.body?.data?.id;
    R['§11: CONTADOR cria solicitação (OPEN)'] = sol.status === 201 && sol.body?.data?.status === 'OPEN';
    const solFranq = await get(`/accounting/solicitacoes?tenantId=${A}`, tA);
    R['§11: franquia A vê a solicitação'] = solFranq.status === 200 && (solFranq.body?.data ?? []).some((s: any) => s.id === solId);
    const solB = await get(`/accounting/solicitacoes?tenantId=${B}`, tB);
    R['§12: franquia B NÃO vê solicitação da franquia A'] = solB.status === 200 && !(solB.body?.data ?? []).some((s: any) => s.id === solId);
    const resp = await post(`/accounting/solicitacoes/${solId}/responder?tenantId=${A}`, tA, { texto: 'Segue anexo com o detalhamento.', status: 'ANSWERED' });
    R['§11: franquia responde → ANSWERED'] = resp.status === 201 && resp.body?.data?.status === 'ANSWERED';
    const respB = await post(`/accounting/solicitacoes/${solId}/responder?tenantId=${B}`, tB, { texto: 'invasao' });
    R['§12: franquia B NÃO responde solicitação de A → 404'] = respB.status === 404;

    // ── §13-§16 · PACOTES CONTÁBEIS (versão + hash + integridade) ───────
    const pk1 = await post(`/accounting/portal/pacotes?tenantId=${A}`, tJoao, { ano: ANO, mes: MES, regime: 'competencia' });
    R['§13: gerar pacote → v1 com hash'] = pk1.status === 201 && pk1.body?.data?.versao === 1 && /^[0-9a-f]{64}$/.test(pk1.body?.data?.conteudoHash ?? '');
    const pk1b = await post(`/accounting/portal/pacotes?tenantId=${A}`, tJoao, { ano: ANO, mes: MES, regime: 'competencia' });
    R['§15: regerar sem mudança → NÃO cria v2 (mesmo hash)'] = pk1b.status === 201 && (pk1b.body?.data?.jaExistente === true || pk1b.body?.data?.versao === 1);
    // muda o conteúdo oficial → nova versão
    await db.query(`INSERT INTO controladoria_lancamentos (tenant_id,tipo,descricao,categoria,valor,data)
      VALUES ($1,'DESPESA','Ajuste G72','Operacional',1234.56,$2)`, [A, `${ANO}-0${MES}-15`]);
    const pk2 = await post(`/accounting/portal/pacotes?tenantId=${A}`, tJoao, { ano: ANO, mes: MES, regime: 'competencia' });
    R['§15/§16: conteúdo mudou → v2 com hash diferente'] = pk2.status === 201 && pk2.body?.data?.versao === 2 && pk2.body?.data?.conteudoHash !== pk1.body?.data?.conteudoHash;
    const pkGet = await get(`/accounting/portal/pacotes/${pk1.body?.data?.id}?tenantId=${A}`, tJoao);
    R['§16: pacote v1 continua íntegro (hash confere)'] = pkGet.status === 200 && pkGet.body?.data?.integro === true;
    const pkList = await get(`/accounting/portal/pacotes?tenantId=${A}&periodo=2026-07`, tJoao);
    R['§15: histórico mostra v1 e v2'] = pkList.status === 200 && (pkList.body?.data ?? []).length >= 2;

    // ── §17-§19 · EXPORTAÇÕES (auditada + idempotente) ─────────────────
    const ex1 = await post(`/accounting/portal/exportacoes?tenantId=${A}`, tJoao, { modulo: 'dre', formato: 'CSV', filtros: { ano: ANO, mes: MES, regime: 'competencia' } });
    R['§17: exportação criada e DISPONIVEL'] = ex1.status === 201 && ex1.body?.data?.status === 'DISPONIVEL';
    const ex2 = await post(`/accounting/portal/exportacoes?tenantId=${A}`, tJoao, { modulo: 'dre', formato: 'CSV', filtros: { ano: ANO, mes: MES, regime: 'competencia' } });
    R['§19: exportação idêntica → MESMO registro (idempotente)'] = ex2.status === 201 && ex2.body?.data?.id === ex1.body?.data?.id;
    const dl = await get(`/accounting/portal/exportacoes/${ex1.body?.data?.id}/download?tenantId=${A}`, tJoao);
    R['§20: download da exportação → base64 + hash'] = dl.status === 200 && String(dl.body?.data?.arquivo ?? '').startsWith('data:') && /^[0-9a-f]{64}$/.test(dl.body?.data?.conteudoHash ?? '');

    // ── §43 · AUDITORIA do portal ─────────────────────────────────────
    const aud = await get(`/accounting/portal/auditoria?tenantId=${A}`, tJoao);
    const acoes = (aud.body?.data ?? []).map((x: any) => x.action);
    R['§43: auditoria registra INVITE_ACCEPT / REQUEST_CREATE / PACKAGE_CREATE / EXPORT_CREATE'] =
      aud.status === 200 &&
      acoes.includes('CONTAB_PORTAL_INVITE_ACCEPT') && acoes.includes('CONTAB_PORTAL_REQUEST_CREATE') &&
      acoes.includes('CONTAB_PORTAL_PACKAGE_CREATE') && acoes.includes('CONTAB_PORTAL_EXPORT_CREATE');

    // ── §29 · REVOGAÇÃO isolada ───────────────────────────────────────
    // dá a João acesso a B também (convite+aceite) para provar isolamento
    const convB = await post(`/accounting/convites?tenantId=${B}`, tB, { cnpj: CNPJ_ABC, emailConvidado: emailJoao, permissoes: permCheias });
    await post(`/accounting/portal/convites/aceitar`, tJoao, { token: convB.body?.data?.token });
    const frDois = await get('/accounting/portal/franquias', tJoao);
    R['§29: João agora atende A e B'] = (frDois.body?.data ?? []).length === 2;
    // revoga A
    await post(`/accounting/escritorios/${firmId}/franquia/revogar`, tA, {});
    await new Promise((r) => setTimeout(r, 300));
    const dreARev = await get(`/accounting/portal/controladoria/dre?tenantId=${A}&ano=${ANO}&mes=${MES}`, tJoao);
    const dreBok = await get(`/accounting/portal/controladoria/dre?tenantId=${B}&ano=${ANO}&mes=${MES}`, tJoao);
    R['§29: revogar A → DRE de A vira 403'] = dreARev.status === 403;
    R['§29: B continua 200 após revogar A'] = dreBok.status === 200;
    const [uJoao] = await db.query(`SELECT status FROM users WHERE id=$1`, [joaoId]);
    R['§29: login de João continua ATIVO (revogar franquia ≠ desativar usuário)'] = uJoao?.status === 'ATIVO';
    const solAposRev = await post(`/accounting/portal/solicitacoes?tenantId=${A}`, tJoao, { assunto: 'apos revogacao', descricao: 'nao deve passar depois da revogacao' });
    R['§29: criar solicitação em A após revogação → 403'] = solAposRev.status === 403;

    console.log(`\n${'═'.repeat(80)}\n  GATE 7.2 · PORTAL CONTÁBIL B2B — E2E\n${'═'.repeat(80)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(80));
    console.log(`  ${all ? '🟢 CONVITE → ACEITE → CONTEXTO → OFICIAL → SOLICITAÇÃO → PACOTE → EXPORT → AUDIT → REVOGAÇÃO ISOLADA' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const t of [A, B, C]) {
      await db.query(`DELETE FROM accounting_exports WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_packages WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_requests WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_invites WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_user_grants WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM accounting_firm_tenants WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM audit_logs WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [t]).catch(() => {});
    }
    await db.query(`DELETE FROM accounting_users WHERE user_id=$1`, [joaoId]).catch(() => {});
    await db.query(`DELETE FROM accounting_firms WHERE regexp_replace(cnpj,'\\D','','g')=$1`, [CNPJ_ABC]).catch(() => {});
    await db.query(`DELETE FROM users WHERE id IN ($1,$2,$3)`, [joaoId, adminAId, adminBId]).catch(() => {});
    for (const t of [A, B, C]) await db.query(`DELETE FROM tenants WHERE id=$1`, [t]).catch(() => {});
    console.log('[cleanup] cenário Gate 7.2 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
