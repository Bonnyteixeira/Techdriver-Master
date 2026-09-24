/* eslint-disable no-console */
/**
 * GATE 9 — Marketplace · concorrência REAL (N=20) contra API + Postgres.
 *   último item de estoque · última unidade de oferta · nº do pedido · pagar comissão.
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
const j = async (r: Response) => ({ status: r.status, body: await r.json().catch(() => ({})) });
const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const patch = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'PATCH', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
const N = 20;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const T = randomUUID(), adm = randomUUID();
  const email = `g9c-${T.slice(0, 8)}@x.test`, PW = 'G9Conc!2026';
  const login = async () => (await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) })).json() as any)?.data?.access_token as string | undefined;

  try {
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at) VALUES ($1,'G9C',$2,'c@x.test','ATIVO','G9C','SP',now(),now())`, [T, `g9c-${T.slice(0, 8)}`]);
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at) VALUES ($1,$2,'A',$3,$4,'TENANT_ADMIN','ATIVO',false,now(),now())`, [adm, T, email, h]);
    const tk = await login(); if (!tk) throw new Error('sem token');

    // ── 1 · último item de estoque: N pedidos concorrentes, estoque = 1 ──
    const p1 = (await post(`/marketplace/${T}/products`, tk, { nome: 'Único', sku: 'U1', preco: 50, quantidade: 1 })).body?.data?.id;
    const peds = await Promise.all(Array.from({ length: N }, () => post(`/marketplace/${T}/orders`, tk, { clienteNome: 'C', tipoItem: 'PRODUTO', itemId: p1, formaPagamento: 'PIX' })));
    const ok201 = peds.filter((x) => x.status === 201).length;
    const [{ q }] = await db.query(`SELECT quantidade q FROM marketplace_products WHERE id=$1`, [p1]);
    R[`§CONC: ${N} pedidos p/ o último item (estoque=1) → 1 venda, estoque=0 (201=${ok201}, estoque=${q})`] = ok201 === 1 && Number(q) === 0;

    // ── 2 · última unidade de oferta: N pedidos, oferta cota = 1 ─────────
    const p2 = (await post(`/marketplace/${T}/products`, tk, { nome: 'Prod2', sku: 'P2', preco: 100, quantidade: 999 })).body?.data?.id;
    const of = (await post(`/marketplace/${T}/offers`, tk, { nome: 'Promo', tipoAlvo: 'PRODUTO', itemId: p2, tipoDesconto: 'PERCENTUAL', desconto: 10, quantidade: 1 })).body?.data?.id;
    const pedsOf = await Promise.all(Array.from({ length: N }, () => post(`/marketplace/${T}/orders`, tk, { clienteNome: 'C', tipoItem: 'PRODUTO', itemId: p2, formaPagamento: 'PIX', ofertaId: of })));
    const ofOk = pedsOf.filter((x) => x.status === 201).length;
    const [{ qu }] = await db.query(`SELECT quantidade_usada qu FROM marketplace_offers WHERE id=$1`, [of]);
    R[`§CONC: ${N} pedidos c/ a última unidade da oferta → 1 usou a oferta, quantidade_usada=1 (201=${ofOk}, usada=${qu})`] = ofOk === 1 && Number(qu) === 1;

    // ── 3 · número do pedido único por tenant sob concorrência ──────────
    const p3 = (await post(`/marketplace/${T}/products`, tk, { nome: 'Prod3', sku: 'P3', preco: 10, quantidade: 999 })).body?.data?.id;
    const pedsNum = await Promise.all(Array.from({ length: N }, () => post(`/marketplace/${T}/orders`, tk, { clienteNome: 'C', tipoItem: 'PRODUTO', itemId: p3, formaPagamento: 'PIX' })));
    const nums = new Set(pedsNum.filter((x) => x.status === 201).map((x) => x.body?.data?.numero));
    const criados = pedsNum.filter((x) => x.status === 201).length;
    const [{ dup }] = await db.query(`SELECT count(*)::int dup FROM (SELECT numero FROM marketplace_orders WHERE tenant_id=$1 GROUP BY numero HAVING count(*)>1) x`, [T]);
    R[`§CONC: ${N} pedidos concorrentes → ${criados} números únicos, 0 colisão (distintos=${nums.size}, dups=${dup})`] = nums.size === criados && Number(dup) === 0;

    // ── 4 · pagar a MESMA comissão N vezes concorrente → 1 despesa ──────
    const parc = (await post(`/marketplace/partners`, tk, { name: 'P', category: 'GERAL', contactEmail: 'p@x.test', cnpj: '11222333000181' })).body?.data?.id;
    await patch(`/marketplace/partners/${parc}/activate`, tk);
    const p4 = (await post(`/marketplace/${T}/products`, tk, { nome: 'Prod4', sku: 'P4', preco: 200, comissaoPercentual: 25, quantidade: 5 })).body?.data?.id;
    const ped4 = (await post(`/marketplace/${T}/orders`, tk, { clienteNome: 'C', tipoItem: 'PRODUTO', itemId: p4, formaPagamento: 'PIX', parceiroId: parc })).body?.data?.id;
    await patch(`/marketplace/orders/${ped4}/status`, tk, { status: 'PAGO' });
    const [{ id: comId }] = await db.query(`SELECT id FROM marketplace_commissions WHERE pedido_id=$1`, [ped4]);
    const pagas = await Promise.all(Array.from({ length: N }, () => patch(`/marketplace/commissions/${comId}/pagar`, tk)));
    const pagas200 = pagas.filter((x) => x.status === 200).length;
    const [{ ld }] = await db.query(`SELECT count(*)::int ld FROM controladoria_lancamentos WHERE tenant_id=$1 AND categoria='Comissão Marketplace'`, [T]);
    R[`§CONC: ${N} pagamentos concorrentes da mesma comissão → 1 sucesso, 1 despesa (200=${pagas200}, lançamentos=${ld})`] = pagas200 === 1 && Number(ld) === 1;

    console.log(`\n${'═'.repeat(84)}\n  GATE 9 · MARKETPLACE — CONCORRÊNCIA REAL (N=${N})\n${'═'.repeat(84)}`);
    let all = true;
    for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(84));
    console.log(`  ${all ? '🟢 SEM ESTOQUE NEGATIVO · SEM OFERTA SOBRE-USADA · SEM COLISÃO DE Nº · SEM DESPESA DUPLICADA' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const tbl of ['marketplace_commissions', 'marketplace_orders', 'marketplace_offers', 'marketplace_products', 'marketplace_partners', 'controladoria_lancamentos', 'audit_logs']) {
      await db.query(`DELETE FROM ${tbl} WHERE tenant_id=$1`, [T]).catch(() => {});
    }
    await db.query(`DELETE FROM users WHERE id=$1`, [adm]).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    console.log('[cleanup] cenário de concorrência Gate 9 removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
