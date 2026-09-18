/* eslint-disable no-console */
/**
 * GATE 9 — Marketplace · Forensic SQL. Cada consulta deve retornar 0 linhas.
 *   DB_HOST=localhost DB_PORT=5434 DB_PASSWORD=... \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate9/forense.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';

const CHECKS: Array<{ nome: string; sql: string }> = [
  { nome: 'pedido de PRODUTO com item inexistente', sql: `
    SELECT o.id FROM marketplace_orders o WHERE o.tipo_item='PRODUTO'
      AND NOT EXISTS (SELECT 1 FROM marketplace_products p WHERE p.id = o.item_id)` },
  { nome: 'pedido de SERVICO com item inexistente', sql: `
    SELECT o.id FROM marketplace_orders o WHERE o.tipo_item='SERVICO'
      AND NOT EXISTS (SELECT 1 FROM marketplace_services s WHERE s.id = o.item_id)` },
  { nome: 'pedido × produto: tenant inconsistente', sql: `
    SELECT o.id FROM marketplace_orders o JOIN marketplace_products p ON p.id = o.item_id WHERE o.tenant_id <> p.tenant_id` },
  { nome: 'pedido com parceiro de outro tenant', sql: `
    SELECT o.id FROM marketplace_orders o JOIN marketplace_partners pa ON pa.id = o.parceiro_id WHERE o.tenant_id <> pa.tenant_id` },
  { nome: 'pedido com oferta de outro tenant', sql: `
    SELECT o.id FROM marketplace_orders o JOIN marketplace_offers of ON of.id = o.oferta_id WHERE o.tenant_id <> of.tenant_id` },
  { nome: 'comissão com pedido inexistente', sql: `
    SELECT c.id FROM marketplace_commissions c WHERE c.pedido_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM marketplace_orders o WHERE o.id = c.pedido_id)` },
  { nome: 'comissão com parceiro de outro tenant', sql: `
    SELECT c.id FROM marketplace_commissions c JOIN marketplace_partners p ON p.id = c.parceiro_id WHERE c.tenant_id <> p.tenant_id` },
  { nome: 'mais de uma comissão para o mesmo (pedido, parceiro)', sql: `
    SELECT pedido_id, parceiro_id FROM marketplace_commissions WHERE pedido_id IS NOT NULL GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'estoque negativo', sql: `SELECT id FROM marketplace_products WHERE quantidade < 0` },
  { nome: 'oferta usada além do limite', sql: `
    SELECT id FROM marketplace_offers WHERE quantidade IS NOT NULL AND quantidade_usada > quantidade` },
  { nome: 'preço/comissão fora do intervalo', sql: `
    SELECT id FROM marketplace_products WHERE preco < 0 OR comissao_percentual < 0 OR comissao_percentual > 100` },
  { nome: 'pedido com valor > subtotal (desconto negativo implícito)', sql: `
    SELECT id FROM marketplace_orders WHERE valor > subtotal + 0.001` },
  { nome: 'SKU duplicado na mesma franquia', sql: `
    SELECT tenant_id, upper(sku) s FROM marketplace_products WHERE sku IS NOT NULL AND sku <> '' GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'CNPJ de parceiro duplicado na franquia (ativos)', sql: `
    SELECT tenant_id, regexp_replace(cnpj,'\\D','','g') c FROM marketplace_partners
    WHERE cnpj IS NOT NULL AND cnpj <> '' AND deleted_at IS NULL GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'número de pedido duplicado', sql: `
    SELECT numero FROM marketplace_orders GROUP BY numero HAVING count(*) > 1` },
  { nome: 'pedido PAGO sem lançamento de receita na Controladoria', sql: `
    SELECT o.id FROM marketplace_orders o WHERE o.status='PAGO'
      AND (o.controladoria_lancamento_id IS NULL
        OR NOT EXISTS (SELECT 1 FROM controladoria_lancamentos l WHERE l.id = o.controladoria_lancamento_id))` },
  { nome: 'comissão PAGA sem lançamento de despesa na Controladoria', sql: `
    SELECT c.id FROM marketplace_commissions c WHERE c.status='PAGA'
      AND (c.controladoria_lancamento_id IS NULL
        OR NOT EXISTS (SELECT 1 FROM controladoria_lancamentos l WHERE l.id = c.controladoria_lancamento_id))` },
  { nome: 'lançamento "Marketplace" órfão (pedido não-PAGO/inexistente)', sql: `
    SELECT l.id FROM controladoria_lancamentos l WHERE l.categoria = 'Marketplace'
      AND NOT EXISTS (SELECT 1 FROM marketplace_orders o WHERE o.controladoria_lancamento_id = l.id AND o.status='PAGO')` },
  { nome: 'pedido CANCELADO ainda vinculado a lançamento na Controladoria', sql: `
    SELECT id FROM marketplace_orders WHERE status='CANCELADO' AND controladoria_lancamento_id IS NOT NULL` },
  { nome: 'pedido criado sem trilha de auditoria', sql: `
    SELECT o.id FROM marketplace_orders o
      WHERE NOT EXISTS (SELECT 1 FROM audit_logs a WHERE a.resource_id = o.id::text AND a.action = 'MARKETPLACE_PEDIDO_CRIACAO')` },
];

async function main() {
  await AppDataSource.initialize();
  try {
    console.log(`\n${'═'.repeat(84)}\n  GATE 9 · MARKETPLACE — FORENSIC SQL (esperado: 0 linhas)\n${'═'.repeat(84)}`);
    let all = true;
    for (const c of CHECKS) {
      const rows = await AppDataSource.query(c.sql);
      const ok = rows.length === 0;
      if (!ok) all = false;
      console.log(`  ${ok ? '✅' : '❌'}  ${c.nome}${ok ? '' : ` → ${rows.length}: ${JSON.stringify(rows).slice(0, 180)}`}`);
    }
    console.log('═'.repeat(84));
    console.log(`  ${all ? '🟢 MODELO ÍNTEGRO — 0 órfão · 0 duplicata · 0 tenant inconsistente · 100% auditável · 100% reconciliado' : '❌ INTEGRIDADE VIOLADA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
