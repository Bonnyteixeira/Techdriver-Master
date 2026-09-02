/* eslint-disable no-console */
/**
 * GATE 8 — Corporativo · Forensic SQL. Cada consulta deve retornar 0 linhas.
 *   DB_HOST=localhost DB_PORT=5434 DB_PASSWORD=... \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate8/forense.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';

const CHECKS: Array<{ nome: string; sql: string }> = [
  { nome: 'contrato órfão (empresa inexistente)', sql: `
    SELECT c.id FROM corporate_contracts c LEFT JOIN corporate_companies e ON e.id = c.empresa_id WHERE e.id IS NULL` },
  { nome: 'centro de custo órfão', sql: `
    SELECT cc.id FROM corporate_cost_centers cc LEFT JOIN corporate_companies e ON e.id = cc.empresa_id WHERE e.id IS NULL` },
  { nome: 'funcionário órfão', sql: `
    SELECT f.id FROM corporate_employees f LEFT JOIN corporate_companies e ON e.id = f.empresa_id WHERE e.id IS NULL` },
  { nome: 'corrida sem empresa', sql: `
    SELECT r.id FROM corporate_rides r LEFT JOIN corporate_companies e ON e.id = r.empresa_id WHERE e.id IS NULL` },
  { nome: 'corrida sem funcionário', sql: `
    SELECT r.id FROM corporate_rides r LEFT JOIN corporate_employees f ON f.id = r.funcionario_id WHERE f.id IS NULL` },
  { nome: 'solicitação sem empresa / sem funcionário', sql: `
    SELECT s.id FROM corporate_ride_requests s
    LEFT JOIN corporate_companies e ON e.id = s.empresa_id
    LEFT JOIN corporate_employees f ON f.id = s.funcionario_id
    WHERE e.id IS NULL OR f.id IS NULL` },
  { nome: 'fatura sem empresa', sql: `
    SELECT inv.id FROM corporate_invoices inv LEFT JOIN corporate_companies e ON e.id = inv.empresa_id WHERE e.id IS NULL` },
  { nome: 'tenant_id inconsistente: corrida × empresa', sql: `
    SELECT r.id FROM corporate_rides r JOIN corporate_companies e ON e.id = r.empresa_id WHERE r.tenant_id <> e.tenant_id` },
  { nome: 'tenant_id inconsistente: contrato × empresa', sql: `
    SELECT c.id FROM corporate_contracts c JOIN corporate_companies e ON e.id = c.empresa_id WHERE c.tenant_id <> e.tenant_id` },
  { nome: 'tenant_id inconsistente: funcionário × empresa', sql: `
    SELECT f.id FROM corporate_employees f JOIN corporate_companies e ON e.id = f.empresa_id WHERE f.tenant_id <> e.tenant_id` },
  { nome: 'tenant_id inconsistente: fatura × empresa', sql: `
    SELECT inv.id FROM corporate_invoices inv JOIN corporate_companies e ON e.id = inv.empresa_id WHERE inv.tenant_id <> e.tenant_id` },
  { nome: 'CNPJ duplicado na mesma franquia', sql: `
    SELECT tenant_id, regexp_replace(cnpj,'\\D','','g') c FROM corporate_companies
    GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'CPF duplicado na mesma empresa', sql: `
    SELECT empresa_id, regexp_replace(cpf,'\\D','','g') c FROM corporate_employees
    WHERE cpf IS NOT NULL AND cpf <> '' GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'fatura duplicada (tenant, empresa, período) não cancelada', sql: `
    SELECT tenant_id, empresa_id, periodo_inicio, periodo_fim FROM corporate_invoices
    WHERE status <> 'CANCELADA' GROUP BY 1,2,3,4 HAVING count(*) > 1` },
  { nome: 'corrida vinculada a fatura CANCELADA (deveria ter sido liberada)', sql: `
    SELECT r.id FROM corporate_rides r JOIN corporate_invoices inv ON inv.id = r.invoice_id WHERE inv.status = 'CANCELADA'` },
  { nome: 'solicitação CONVERTIDA sem corrida gerada', sql: `
    SELECT s.id FROM corporate_ride_requests s
    WHERE s.status = 'CONVERTIDA' AND NOT EXISTS (SELECT 1 FROM corporate_rides r WHERE r.request_id = s.id)` },
  { nome: 'mais de uma corrida para a mesma solicitação', sql: `
    SELECT request_id FROM corporate_rides WHERE request_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1` },
  { nome: 'fatura PAGA sem lançamento espelho na Controladoria', sql: `
    SELECT inv.id FROM corporate_invoices inv
    WHERE inv.status = 'PAGA' AND (inv.controladoria_lancamento_id IS NULL
      OR NOT EXISTS (SELECT 1 FROM controladoria_lancamentos l WHERE l.id = inv.controladoria_lancamento_id))` },
  { nome: 'lançamento "Convênio Corporativo" órfão (fatura não-PAGA ou inexistente)', sql: `
    SELECT l.id FROM controladoria_lancamentos l
    WHERE l.categoria = 'Convênio Corporativo'
      AND NOT EXISTS (SELECT 1 FROM corporate_invoices inv WHERE inv.controladoria_lancamento_id = l.id AND inv.status = 'PAGA')` },
  { nome: 'ação relevante sem trilha de auditoria (fatura criada)', sql: `
    SELECT inv.id FROM corporate_invoices inv
    WHERE NOT EXISTS (SELECT 1 FROM audit_logs a WHERE a.resource_id = inv.id::text AND a.action = 'CORPORATE_FATURA_CRIACAO')` },
];

async function main() {
  await AppDataSource.initialize();
  try {
    console.log(`\n${'═'.repeat(84)}\n  GATE 8 · CORPORATIVO — FORENSIC SQL (esperado: 0 linhas em tudo)\n${'═'.repeat(84)}`);
    let all = true;
    for (const c of CHECKS) {
      const rows = await AppDataSource.query(c.sql);
      const ok = rows.length === 0;
      if (!ok) all = false;
      console.log(`  ${ok ? '✅' : '❌'}  ${c.nome}${ok ? '' : ` → ${rows.length}: ${JSON.stringify(rows).slice(0, 200)}`}`);
    }
    console.log('═'.repeat(84));
    console.log(`  ${all ? '🟢 MODELO ÍNTEGRO — 0 órfão · 0 duplicata · 0 inconsistência de tenant · 100% auditável' : '❌ INTEGRIDADE VIOLADA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
