/* eslint-disable no-console */
/**
 * GATE 9 — Marketplace · auditoria forense: multi-tenant, IDOR, mass-assignment,
 * motor de pedido (snapshot/estoque/oferta/máquina de estados), comissão
 * (derivada/idempotente/histórica), reconciliação com a Controladoria,
 * delete guards, unicidade. API + Postgres reais.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_HOST=localhost DB_PORT=5434 \
 *   DB_PASSWORD=... API=http://localhost:3001/api/v1 \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate9/ofensivo.ts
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
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const del = (p: string, t: string) => fetch(`${API}${p}`, { method: 'DELETE', headers: H(t) }).then(j);

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};

  const A = randomUUID(), B = randomUUID();
  const aAdm = randomUUID(), bAdm = randomUUID(), mgrId = randomUUID();
  const eA = `g9a-${A.slice(0, 8)}@x.test`, eB = `g9b-${B.slice(0, 8)}@x.test`, eM = `g9m-${mgrId.slice(0, 8)}@x.test`;
  const PW = 'G9Ofensivo!2026';

  const seedTenant = (id: string, nome: string, cidade: string) =>
    db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
      VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [id, nome, `g9-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, cidade]);
  const seedUser = async (id: string, email: string, role: string, tid: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G9',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tid, email, h, role]);
  };
  const login = async (email: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    return (await r.json() as any)?.data?.access_token as string | undefined;
  };
  const prod = (t: string, tk: string, x: Record<string, unknown> = {}) =>
    post(`/marketplace/${t}/products`, tk, { nome: 'Widget', sku: 'SKU-1', preco: 100, comissaoPercentual: 10, quantidade: 5, ...x });
  const parc = (t: string, tk: string, x: Record<string, unknown> = {}) =>
    post(`/marketplace/partners`, tk, { name: 'Parceiro X', category: 'GERAL', contactEmail: 'p@x.test', cnpj: '11222333000181', ...x });
  const pedido = (t: string, tk: string, x: Record<string, unknown>) =>
    post(`/marketplace/${t}/orders`, tk, { clienteNome: 'Cliente', tipoItem: 'PRODUTO', formaPagamento: 'PIX', ...x });

  try {
    await seedTenant(A, 'TechDriver Catanduva', 'G9-Cat');
    await seedTenant(B, 'TechDriver Floripa', 'G9-Flr');
    await seedUser(aAdm, eA, 'TENANT_ADMIN', A);
    await seedUser(bAdm, eB, 'TENANT_ADMIN', B);
    await seedUser(mgrId, eM, 'MANAGER', A);
    const tA = await login(eA), tB = await login(eB), tM = await login(eM);
    R['setup: admins A/B + MANAGER logam'] = !!tA && !!tB && !!tM;
    if (!tA || !tB || !tM) throw new Error('sem token');

    // ── cenário base em A ──────────────────────────────────────────────
    const pA = (await prod(A, tA)).body?.data?.id;
    const parcRes = await parc(A, tA);
    const parcA = parcRes.body?.data?.id;
    R['setup: produto + parceiro criados em A'] = !!pA && !!parcA && parcRes.status === 201;
    await patch(`/marketplace/partners/${parcA}/activate`, tA);

    // ─────────────────────── MULTI-TENANT / IDOR ────────────────────────
    const gB = await get(`/marketplace/products?tenantId=${A}`, tB);
    R['MT: B lista products forçando ?tenantId=A → não vê produto de A'] = gB.status === 200 && !(gB.body?.data ?? []).some((p: any) => p.id === pA);
    const uB = await patch(`/marketplace/products/${pA}`, tB, { preco: 1 });
    R['MT/IDOR: B edita produto de A → 404'] = uB.status === 404;
    const dB = await del(`/marketplace/products/${pA}`, tB);
    R['MT/IDOR: B apaga produto de A → 404'] = dB.status === 404;
    // §pedido de B referenciando produto de A
    const pedCross = await pedido(A, tB, { itemId: pA });
    R['MT: B cria pedido de produto de A (token B → resolveScope=B) → produto não é de B → 404'] = pedCross.status === 404;
    const pedCrossB = await pedido(B, tB, { itemId: pA });
    R['CROSS-TENANT: pedido em B referenciando itemId de A → 404'] = pedCrossB.status === 404;

    // ─────────────────────── MASS ASSIGNMENT / DTO ─────────────────────
    const massTenant = await prod(A, tA, { sku: 'SKU-MASS', tenantId: B });
    R['MASS: criar produto com tenantId no corpo → 400'] = massTenant.status === 400;
    const massStatusPed = await pedido(A, tA, { itemId: pA, valor: 999999, status: 'PAGO', numero: 'FORJADO', comissaoPercentual: 99 });
    R['MASS: criar pedido com valor/status/numero/comissao forjados → 400'] = massStatusPed.status === 400;
    const badPreco = await prod(A, tA, { sku: 'SKU-NEG', preco: -50 });
    R['DTO: preço negativo → 400'] = badPreco.status === 400;
    const badComissao = await prod(A, tA, { sku: 'SKU-CP', comissaoPercentual: 250 });
    R['DTO: comissão > 100% → 400'] = badComissao.status === 400;
    const lixoStatus = await patch(`/marketplace/orders/${randomUUID()}/status`, tA, { status: 'BANANA' });
    R['DTO: status de pedido inválido "BANANA" → 400'] = lixoStatus.status === 400;

    // ─────────────────────── RBAC ──────────────────────────────────────
    const mgrCreate = await prod(A, tM, { sku: 'SKU-MGR' });
    R['RBAC: MANAGER cria produto (é READ+WRITE de catálogo no @Roles) → 201'] = mgrCreate.status === 201;
    // (partner write exige MASTER/SUPER/TENANT_ADMIN — MANAGER não)
    const mgrParc = await parc(A, tM, { cnpj: '55555555000155' });
    R['RBAC: MANAGER NÃO cadastra parceiro (só MASTER/SUPER/TENANT_ADMIN) → 403'] = mgrParc.status === 403;

    // ─────────────────────── MOTOR DE PEDIDO — SNAPSHOT ────────────────
    const ped1 = await pedido(A, tA, { itemId: pA });
    const ped1Id = ped1.body?.data?.id;
    R['SNAPSHOT: pedido deriva subtotal/valor do produto (100,00), ignora o cliente'] =
      ped1.status === 201 && Math.abs(Number(ped1.body?.data?.valor) - 100) < 0.01 && Math.abs(Number(ped1.body?.data?.subtotal) - 100) < 0.01;
    R['SNAPSHOT: pedido copia comissaoPercentual do produto (10)'] = Math.abs(Number(ped1.body?.data?.comissaoPercentual) - 10) < 0.01;
    R['SNAPSHOT: número do pedido é escopado por tenant'] = String(ped1.body?.data?.numero ?? '').includes(A.slice(0, 8));
    // alterar o produto depois NÃO muda o pedido
    await patch(`/marketplace/products/${pA}`, tA, { preco: 500, comissaoPercentual: 50 });
    const ped1Re = await get(`/marketplace/orders?tenantId=${A}`, tA);
    const ped1Now = (ped1Re.body?.data ?? []).find((p: any) => p.id === ped1Id);
    R['SNAPSHOT: alterar preço/comissão do produto NÃO altera o pedido histórico'] =
      Math.abs(Number(ped1Now?.valor) - 100) < 0.01 && Math.abs(Number(ped1Now?.comissaoPercentual) - 10) < 0.01;
    await patch(`/marketplace/products/${pA}`, tA, { preco: 100, comissaoPercentual: 10 });

    // ─────────────────────── ESTOQUE ──────────────────────────────────
    const qRows = await db.query(`SELECT quantidade q FROM marketplace_products WHERE id=$1`, [pA]);
    const qAntes = qRows[0]?.q;
    R['ESTOQUE: criar pedido baixou o estoque de 5 para 4'] = Number(qAntes) === 4;
    // esgota o estoque
    for (let i = 0; i < 4; i++) await pedido(A, tA, { itemId: pA });
    const semEstoque = await pedido(A, tA, { itemId: pA });
    R['ESTOQUE: pedido sem estoque → 422'] = semEstoque.status === 422;

    // ─────────────────────── PRODUTO INATIVO ──────────────────────────
    await patch(`/marketplace/products/${pA}`, tA, { status: 'INATIVO', quantidade: 10 });
    const inativo = await pedido(A, tA, { itemId: pA });
    R['REGRA: pedido de produto INATIVO → 422'] = inativo.status === 422;
    await patch(`/marketplace/products/${pA}`, tA, { status: 'ATIVO' });

    // ─────────────────────── PARCEIRO SUSPENSO ────────────────────────
    await patch(`/marketplace/partners/${parcA}/suspend`, tA);
    const parcSusp = await pedido(A, tA, { itemId: pA, parceiroId: parcA });
    R['REGRA: pedido com parceiro SUSPENSO → 422'] = parcSusp.status === 422;
    await patch(`/marketplace/partners/${parcA}/activate`, tA);

    // ─────────────────────── OFERTA ───────────────────────────────────
    const of1 = await post(`/marketplace/${A}/offers`, tA, { nome: 'Promo', tipoAlvo: 'PRODUTO', itemId: pA, tipoDesconto: 'PERCENTUAL', desconto: 20, quantidade: 1 });
    const of1Id = of1.body?.data?.id;
    R['setup: oferta criada (20% off, 1 unidade)'] = of1.status === 201;
    const pedOferta = await pedido(A, tA, { itemId: pA, ofertaId: of1Id });
    R['OFERTA: pedido com oferta aplica 20% → valor 80,00'] = pedOferta.status === 201 && Math.abs(Number(pedOferta.body?.data?.valor) - 80) < 0.01;
    const pedOferta2 = await pedido(A, tA, { itemId: pA, ofertaId: of1Id });
    R['OFERTA: 2º pedido com a mesma oferta (cota=1) → 422 esgotada'] = pedOferta2.status === 422;
    // oferta expirada
    await patch(`/marketplace/offers/${of1Id}`, tA, { validade: '2020-01-01' });
    const pedExpirada = await pedido(A, tA, { itemId: pA, ofertaId: of1Id });
    R['OFERTA: pedido com oferta expirada → 422'] = pedExpirada.status === 422;

    // ─────────────────────── MÁQUINA DE ESTADOS DO PEDIDO ─────────────
    const pd = (await pedido(A, tA, { itemId: pA })).body?.data?.id;
    const pulaPago = await patch(`/marketplace/orders/${pd}/status`, tA, { status: 'CONCLUIDO' });
    R['PEDIDO: PENDENTE → CONCLUIDO direto → 422'] = pulaPago.status === 422;
    await patch(`/marketplace/orders/${pd}/status`, tA, { status: 'PAGO' });
    const rePagar = await patch(`/marketplace/orders/${pd}/status`, tA, { status: 'PAGO' });
    R['PEDIDO: pagar duas vezes → 409'] = rePagar.status === 409;

    // ─────────────────────── COMISSÃO DERIVADA + RECONCILIAÇÃO ────────
    const pedC = await pedido(A, tA, { itemId: pA, parceiroId: parcA });
    const pedCId = pedC.body?.data?.id;
    await patch(`/marketplace/orders/${pedCId}/status`, tA, { status: 'PAGO' });
    const [com] = await db.query(`SELECT valor_gerado, base_calculo, status, percentual FROM marketplace_commissions WHERE pedido_id=$1`, [pedCId]);
    R['COMISSÃO: pedido PAGO gerou 1 comissão derivada (10% de 100 = 10,00)'] =
      !!com && Math.abs(Number(com.valor_gerado) - 10) < 0.01 && Math.abs(Number(com.base_calculo) - 100) < 0.01;
    const [lancPed] = await db.query(`SELECT valor, tipo FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Marketplace' AND descricao LIKE '%'||(SELECT numero FROM marketplace_orders WHERE id=$2)`, [A, pedCId]);
    R['RECON: pedido PAGO gerou RECEITA na Controladoria de mesmo valor (100,00)'] =
      !!lancPed && lancPed.tipo === 'RECEITA' && Math.abs(Number(lancPed.valor) - 100) < 0.01;

    // pagamento da comissão → DESPESA + idempotência
    const [{ id: comId }] = await db.query(`SELECT id FROM marketplace_commissions WHERE pedido_id=$1`, [pedCId]);
    const pagar1 = await patch(`/marketplace/commissions/${comId}/pagar`, tA);
    const pagar2 = await patch(`/marketplace/commissions/${comId}/pagar`, tA);
    R['COMISSÃO: pagar → 200; pagar de novo → 409 (idempotente)'] = pagar1.status === 200 && pagar2.status === 409;
    const [lancCom] = await db.query(`SELECT valor, tipo FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Comissão Marketplace'`, [A]);
    R['RECON: comissão PAGA gerou 1 DESPESA na Controladoria (10,00)'] = !!lancCom && lancCom.tipo === 'DESPESA' && Math.abs(Number(lancCom.valor) - 10) < 0.01;
    const [{ ln: lnCom }] = await db.query(`SELECT count(*)::int ln FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Comissão Marketplace'`, [A]);
    R['RECON: pagar a comissão 2x NÃO duplicou o lançamento'] = lnCom === 1;

    // ─────────────────────── CANCELAMENTO EM CASCATA ─────────────────
    const [{ q: estAntesCanc }] = await db.query(`SELECT quantidade q FROM marketplace_products WHERE id=$1`, [pA]);
    await patch(`/marketplace/orders/${pedCId}/status`, tA, { status: 'CANCELADO' });
    const [{ q: estDepoisCanc }] = await db.query(`SELECT quantidade q FROM marketplace_products WHERE id=$1`, [pA]);
    R['CANCELAMENTO: devolve o estoque (+1)'] = Number(estDepoisCanc) === Number(estAntesCanc) + 1;
    const [{ lp }] = await db.query(`SELECT count(*)::int lp FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Marketplace' AND descricao LIKE '%'||(SELECT numero FROM marketplace_orders WHERE id=$2)`, [A, pedCId]);
    R['CANCELAMENTO: reverte a RECEITA da Controladoria do pedido pago'] = lp === 0;
    const [{ cp: comPendentes }] = await db.query(`SELECT count(*)::int cp FROM marketplace_commissions WHERE pedido_id=$1 AND status='PENDENTE'`, [pedCId]);
    R['CANCELAMENTO: comissões PENDENTES do pedido são removidas (a paga fica)'] = comPendentes === 0;

    // ─────────────────────── DELETE GUARDS ──────────────────────────
    const delProd = await del(`/marketplace/products/${pA}`, tA);
    R['DELETE: produto com pedidos no histórico → 409'] = delProd.status === 409;
    const delComPaga = await del(`/marketplace/commissions/${comId}`, tA);
    R['DELETE: comissão PAGA → 409'] = delComPaga.status === 409;

    // ─────────────────────── UNICIDADE ──────────────────────────────
    const dupSku = await prod(A, tA, { sku: 'SKU-1' }); // já existe
    R['DUP: 2º produto com o mesmo SKU na franquia → 409'] = dupSku.status === 409;
    const dupCnpj = await parc(A, tA, { cnpj: '11.222.333/0001-81' }); // mesmo CNPJ formatado
    R['DUP: 2º parceiro com o mesmo CNPJ na franquia → 409'] = dupCnpj.status === 409;

  } catch (e) {
    console.error('\n[HARNESS ERRO]', (e as Error).message);
  } finally {
    console.log(`\n${'═'.repeat(88)}\n  GATE 9 · MARKETPLACE — AUDITORIA FORENSE (multi-tenant · motor · comissão · Controladoria)\n${'═'.repeat(88)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(88));
    console.log(`  ${all && Object.keys(R).length >= 40 ? '🟢 SEM VAZAMENTO · SNAPSHOT ÍNTEGRO · ESTOQUE/OFERTA ATÔMICOS · COMISSÃO DERIVADA · RECONCILIA' : '❌ FALHA / INCOMPLETO'}`);
    process.exitCode = all ? 0 : 1;
    for (const t of [A, B]) {
      for (const tbl of ['marketplace_commissions', 'marketplace_orders', 'marketplace_offers', 'marketplace_products', 'marketplace_services', 'marketplace_benefits', 'marketplace_agreements', 'marketplace_insurances', 'marketplace_courses', 'marketplace_subscriptions', 'marketplace_partners', 'controladoria_lancamentos', 'audit_logs']) {
        await db.query(`DELETE FROM ${tbl} WHERE tenant_id = $1`, [t]).catch(() => {});
      }
    }
    await db.query(`DELETE FROM users WHERE id IN ($1,$2,$3)`, [aAdm, bAdm, mgrId]).catch(() => {});
    for (const t of [A, B]) await db.query(`DELETE FROM tenants WHERE id = $1`, [t]).catch(() => {});
    console.log('[cleanup] cenário Gate 9 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
