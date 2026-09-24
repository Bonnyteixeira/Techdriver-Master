/* eslint-disable no-console */
/**
 * GATE 7.1 — Portal Contábil Multi-Franquia. E2E contra API + Postgres reais.
 *
 * Cenário: escritório ABC · usuário João · franquias A, B, C.
 *   ABC↔A ATIVO · ABC↔B ATIVO · ABC↔C NÃO (nunca convidado)
 *   João: grant A + B (com controladoria.view/documentos.view/download) · C não
 *
 * Prova:
 *   §10/§13  GET /portal/franquias → João vê A e B, nunca C
 *   §15/§16  GET /portal/controladoria/dre?tenantId=A == Controladoria oficial (R$ 0,00)
 *   §12/§30  tenantId=C → 403 (sem relação) · doc de C → 403/404
 *   §33      João sem grant p/ B em 'documentos.download' → 403 nesse recurso, 200 no que tem
 *   §28      revogar ABC↔A → DRE de A vira 403; B continua 200; escritório e C intactos
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate7/portal-multifranquia.ts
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
const PW = 'Joao!Portal2026';
const ANO = 2026, MES = 7;
const near = (a: number, b: number, t = 0.01) => Math.abs(Number(a) - Number(b)) <= t;
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
async function get(path: string, token: string): Promise<{ status: number; body: any }> {
  const r = await fetch(`${API}${path}`, { headers: H(token) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const agg = new ControladoriaAggregationService(
    AppDataSource.getRepository(ControladoriaLancamento), AppDataSource.getRepository(Setting));
  const results: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID(), C = randomUUID();
  const firmId = randomUUID(), accUserId = randomUUID(), loginId = randomUUID();
  const docCId = randomUUID();
  const email = `joao-${firmId.slice(0, 8)}@abc.test`;

  const seedTenant = async (id: string, nome: string, comissao: number) => {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
      [id, nome, `g71-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, `G71-${id.slice(0, 8)}`]);
    if (comissao > 0) {
      const wid = randomUUID();
      await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, id, id]);
      await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,description,created_at)
        VALUES ($1,$2,$3,'COMISSAO',$4,$4,'CONCLUIDO',$5,'x',$6)`, [randomUUID(), wid, id, comissao, randomUUID(), `${ANO}-0${MES}-10 12:00:00`]);
    }
  };

  try {
    await seedTenant(A, 'TechDriver Catanduva', 12345.67);
    await seedTenant(B, 'TechDriver Florianopolis', 8000);
    await seedTenant(C, 'TechDriver Campinas', 5000);

    // escritório GLOBAL
    await db.query(`INSERT INTO accounting_firms (id,tenant_id,razao_social,nome_fantasia,cnpj,telefone_comercial,whatsapp,email_principal,logradouro,numero,bairro,cidade,estado,responsavel_nome,responsavel_cpf,responsavel_crc,responsavel_telefone,responsavel_whatsapp,responsavel_email,status,created_at)
      VALUES ($1,$2,'ABC Contabilidade LTDA','ABC Contabilidade','11222333000181','1','1','abc@c.test','r','1','b','c','SP','Resp','000','SP1','1','1','resp@c.test','ATIVO',now())`, [firmId, A]);
    // login do usuário João (CONTADOR, sem tenant)
    const hash = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,'Joao Silva',$2,$3,'CONTADOR','ATIVO',false,now(),now())`, [loginId, email, hash]);
    await db.query(`INSERT INTO accounting_users (id,tenant_id,escritorio_id,nome,cargo,email,status,user_id,created_at) VALUES ($1,NULL,$2,'Joao Silva','CONTADOR',$3,'ATIVO',$4,now())`, [accUserId, firmId, email, loginId]);

    // relações: A e B ATIVO, C nunca
    const permFull = JSON.stringify({ controladoria: { view: true }, documentos: { view: true, download: true } });
    const permBsemDownload = JSON.stringify({ controladoria: { view: true }, documentos: { view: true, download: false } });
    for (const [tid, perm] of [[A, permFull], [B, permBsemDownload]] as [string, string][]) {
      await db.query(`INSERT INTO accounting_firm_tenants (accounting_firm_id,tenant_id,status,permissoes,ativo_em) VALUES ($1,$2,'ATIVO',$3::jsonb,now())`, [firmId, tid, perm]);
      await db.query(`INSERT INTO accounting_user_grants (accounting_user_id,tenant_id,permissoes) VALUES ($1,$2,$3::jsonb)`, [accUserId, tid, perm]);
    }
    // documento de C (que João não deve tocar)
    await db.query(`INSERT INTO accounting_documents (id,tenant_id,nome,categoria,arquivo,tipo_arquivo,tamanho_bytes,autor,franquia_nome,status,created_at)
      VALUES ($1,$2,'segredo-de-Campinas','fiscal','data:text/plain;base64,U0VD','txt',3,'adm','Campinas','ENVIADO',now())`, [docCId, C]);
    // documento de A (que João pode baixar)
    const docAId = randomUUID();
    await db.query(`INSERT INTO accounting_documents (id,tenant_id,nome,categoria,arquivo,tipo_arquivo,tamanho_bytes,autor,franquia_nome,status,created_at)
      VALUES ($1,$2,'balanco-catanduva','fiscal','data:text/plain;base64,QkFM','txt',3,'adm','Catanduva','ENVIADO',now())`, [docAId, A]);

    // ── login ──
    const lr = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const token = (await lr.json() as any)?.data?.access_token;
    results['setup: João (CONTADOR) loga'] = !!token;
    if (!token) throw new Error('sem token');

    // ── §10/§13 · Minhas Franquias ──
    const fr = await get('/accounting/portal/franquias', token);
    const nomes = (fr.body?.data ?? []).map((x: any) => x.nome).sort();
    results['§13: GET /portal/franquias → João vê A e B'] = fr.status === 200 && nomes.length === 2 && nomes.includes('TechDriver Catanduva') && nomes.includes('TechDriver Florianopolis');
    results['§12: /portal/franquias NÃO contém Campinas (sem relação)'] = !JSON.stringify(fr.body).includes('Campinas');

    // ── §15/§16 · DRE do Portal == Controladoria oficial ──
    const dreP = await get(`/accounting/portal/controladoria/dre?tenantId=${A}&ano=${ANO}&mes=${MES}&regime=competencia`, token);
    const dreOficial = await agg.dreTenant(A, ANO, MES, 'competencia');
    results['§15: GET /portal/controladoria/dre?tenantId=A → 200'] = dreP.status === 200;
    results['§16: DRE do Portal == Controladoria oficial (ao centavo)'] =
      dreP.status === 200 && near(dreP.body?.data?.resultadoOperacional, dreOficial.resultadoOperacional) && near(dreP.body?.data?.receitaBruta, dreOficial.receitaBruta);
    const reco = await get(`/accounting/portal/controladoria/reconciliacao?tenantId=${A}&ano=${ANO}&mes=${MES}`, token);
    results['§44: reconciliação Portal × Controladoria = R$ 0,00'] = reco.status === 200 && reco.body?.data?.ok === true && near(reco.body?.data?.diferenca, 0);

    // ── §12/§30 · tenantId de franquia SEM relação → 403 ──
    const dreC = await get(`/accounting/portal/controladoria/dre?tenantId=${C}&ano=${ANO}&mes=${MES}`, token);
    results['§30: DRE com tenantId=C (sem relação) → 403'] = dreC.status === 403;
    const dreOutro = await get(`/accounting/portal/controladoria/dre?tenantId=${randomUUID()}&ano=${ANO}&mes=${MES}`, token);
    results['§31: DRE com tenantId aleatório → 403'] = dreOutro.status === 403;

    // ── §28 · documento cross-tenant ──
    const dlC = await get(`/accounting/portal/documentos/${docCId}/download?tenantId=${C}`, token);
    results['§28: baixar documento de Campinas (sem relação) → 403'] = dlC.status === 403;
    const dlCviaA = await get(`/accounting/portal/documentos/${docCId}/download?tenantId=${A}`, token);
    results['§28: doc de C pedido com tenantId=A → 404 (não vaza)'] = dlCviaA.status === 404;
    const dlA = await get(`/accounting/portal/documentos/${docAId}/download?tenantId=${A}`, token);
    results['§18: baixar documento de A (autorizado) → 200 + base64'] = dlA.status === 200 && String(dlA.body?.data?.arquivo ?? '').startsWith('data:');

    // ── §33 · permissão POR RELAÇÃO ──
    const dlB = await get(`/accounting/portal/documentos/${docAId}/download?tenantId=${B}`, token); // doc é de A → 404 de qq forma
    const listB = await get(`/accounting/portal/documentos?tenantId=${B}`, token);
    results['§33: João LÊ documentos de B (documentos.view=true em B)'] = listB.status === 200;
    // download em B: grant tem download=false → 403 (mesmo que o doc existisse)
    const docBId = randomUUID();
    await db.query(`INSERT INTO accounting_documents (id,tenant_id,nome,categoria,arquivo,tipo_arquivo,tamanho_bytes,autor,franquia_nome,status,created_at)
      VALUES ($1,$2,'doc-b','fiscal','data:text/plain;base64,QkI=','txt',2,'a','B','ENVIADO',now())`, [docBId, B]);
    const dlBreal = await get(`/accounting/portal/documentos/${docBId}/download?tenantId=${B}`, token);
    results['§33: João NÃO baixa documento em B (documentos.download=false em B) → 403'] = dlBreal.status === 403;
    void dlB;

    // ── §28 · revogar ABC↔A não toca B nem C ──
    await db.query(`UPDATE accounting_firm_tenants SET status='REVOGADO', revogado_em=now() WHERE accounting_firm_id=$1 AND tenant_id=$2`, [firmId, A]);
    await new Promise((r) => setTimeout(r, 300));
    const dreAaposRevogar = await get(`/accounting/portal/controladoria/dre?tenantId=${A}&ano=${ANO}&mes=${MES}`, token);
    const dreBaindaOk = await get(`/accounting/portal/controladoria/dre?tenantId=${B}&ano=${ANO}&mes=${MES}`, token);
    const franquiasAposRevogar = await get('/accounting/portal/franquias', token);
    results['§28: após revogar ABC↔A → DRE de A vira 403'] = dreAaposRevogar.status === 403;
    results['§28: B continua funcionando (200) após revogar A'] = dreBaindaOk.status === 200;
    results['§28: /portal/franquias agora só mostra B'] = (franquiasAposRevogar.body?.data ?? []).length === 1;
    const [{ vivo }] = await db.query(`SELECT status vivo FROM users WHERE id=$1`, [loginId]);
    results['§28: o login de João continua ATIVO (revogar uma franquia ≠ desativar o usuário)'] = vivo === 'ATIVO';

    console.log(`\n${'═'.repeat(78)}\n  GATE 7.1 · PORTAL CONTÁBIL MULTI-FRANQUIA — E2E\n${'═'.repeat(78)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(78));
    console.log(`  ${all ? '🟢 1 ESCRITÓRIO → N FRANQUIAS · ISOLADO · CONSISTENTE COM A CONTROLADORIA' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await db.query(`DELETE FROM accounting_user_grants WHERE accounting_user_id=$1`, [accUserId]).catch(() => {});
    await db.query(`DELETE FROM accounting_firm_tenants WHERE accounting_firm_id=$1`, [firmId]).catch(() => {});
    await db.query(`DELETE FROM accounting_users WHERE id=$1`, [accUserId]).catch(() => {});
    await db.query(`DELETE FROM accounting_firms WHERE id=$1`, [firmId]).catch(() => {});
    await db.query(`DELETE FROM users WHERE id=$1`, [loginId]).catch(() => {});
    for (const t of [A, B, C]) {
      await db.query(`DELETE FROM accounting_documents WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM audit_logs WHERE tenant_id=$1`, [t]).catch(() => {});
      await db.query(`DELETE FROM tenants WHERE id=$1`, [t]).catch(() => {});
    }
    console.log('[cleanup] cenário Gate 7.1 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
