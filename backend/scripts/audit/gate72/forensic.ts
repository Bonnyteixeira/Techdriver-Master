/* eslint-disable no-console */
/**
 * GATE 7.2 — Forensic SQL (§55/§56/§57): detecção de estados impossíveis no
 * modelo do Portal Contábil. Roda contra o Postgres real; cada consulta deve
 * retornar 0 linhas.
 *
 *   DB_HOST=localhost DB_PORT=5434 DB_PASSWORD=... \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/gate72/forensic.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';

const CHECKS: Array<{ nome: string; sql: string }> = [
  { nome: 'escritórios com CNPJ normalizado duplicado', sql: `
    SELECT regexp_replace(cnpj,'\\D','','g') c, count(*) n FROM accounting_firms
    GROUP BY 1 HAVING count(*) > 1` },
  { nome: 'relações duplicadas (firm, tenant)', sql: `
    SELECT accounting_firm_id, tenant_id, count(*) FROM accounting_firm_tenants
    GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'grants duplicados (user, tenant)', sql: `
    SELECT accounting_user_id, tenant_id, count(*) FROM accounting_user_grants
    GROUP BY 1,2 HAVING count(*) > 1` },
  { nome: 'grant para accounting_user inexistente', sql: `
    SELECT g.id FROM accounting_user_grants g
    LEFT JOIN accounting_users u ON u.id = g.accounting_user_id WHERE u.id IS NULL` },
  { nome: 'relação para accounting_firm inexistente', sql: `
    SELECT r.id FROM accounting_firm_tenants r
    LEFT JOIN accounting_firms f ON f.id = r.accounting_firm_id WHERE f.id IS NULL` },
  { nome: 'accounting_user com escritório inexistente', sql: `
    SELECT u.id FROM accounting_users u
    LEFT JOIN accounting_firms f ON f.id = u.escritorio_id WHERE f.id IS NULL` },
  { nome: 'accounting_user com user_id (login) inexistente', sql: `
    SELECT u.id FROM accounting_users u
    WHERE u.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users x WHERE x.id = u.user_id)` },
  { nome: 'login de accounting_user com papel != CONTADOR', sql: `
    SELECT u.id, x.role FROM accounting_users u JOIN users x ON x.id = u.user_id
    WHERE x.role <> 'CONTADOR'` },
  { nome: 'grant apontando para tenant inexistente', sql: `
    SELECT g.id FROM accounting_user_grants g
    LEFT JOIN tenants t ON t.id = g.tenant_id WHERE t.id IS NULL` },
  { nome: 'relação apontando para tenant inexistente', sql: `
    SELECT r.id FROM accounting_firm_tenants r
    LEFT JOIN tenants t ON t.id = r.tenant_id WHERE t.id IS NULL` },
  { nome: 'solicitação sem tenant / sem escritório', sql: `
    SELECT id FROM accounting_requests WHERE tenant_id IS NULL OR accounting_firm_id IS NULL` },
  { nome: 'pacote sem tenant / sem hash', sql: `
    SELECT id FROM accounting_packages WHERE tenant_id IS NULL OR conteudo_hash IS NULL OR length(conteudo_hash) <> 64` },
  { nome: 'pacotes com versão duplicada na mesma (firm,tenant,periodo,regime)', sql: `
    SELECT accounting_firm_id, tenant_id, periodo, regime, versao, count(*)
    FROM accounting_packages GROUP BY 1,2,3,4,5 HAVING count(*) > 1` },
  { nome: 'exportação sem auditoria de criação', sql: `
    SELECT e.id FROM accounting_exports e
    WHERE NOT EXISTS (SELECT 1 FROM audit_logs a
      WHERE a.resource_id = e.id::text AND a.action = 'CONTAB_PORTAL_EXPORT_CREATE')` },
  { nome: 'convite ACEITO sem accounting_firm_id resolvido', sql: `
    SELECT id FROM accounting_invites WHERE status = 'ACEITO' AND accounting_firm_id IS NULL` },
  { nome: 'convite PENDENTE vencido (deveria ter expirado na leitura)', sql: `
    SELECT id FROM accounting_invites WHERE status = 'PENDENTE' AND expira_em < now() - interval '1 day'` },
  { nome: 'download de documento/exportação sem trilha de auditoria', sql: `
    SELECT a.id FROM audit_logs a
    WHERE a.action IN ('CONTAB_PORTAL_DOCUMENTO_DOWNLOAD','CONTAB_PORTAL_EXPORT_DOWNLOAD')
      AND (a.tenant_id IS NULL OR a.metadata->>'escritorioId' IS NULL)` },
];

async function main() {
  await AppDataSource.initialize();
  try {
    console.log(`\n${'═'.repeat(80)}\n  GATE 7.2 · FORENSIC SQL — estados impossíveis (esperado: 0 linhas em tudo)\n${'═'.repeat(80)}`);
    let all = true;
    for (const c of CHECKS) {
      const rows = await AppDataSource.query(c.sql);
      const ok = rows.length === 0;
      if (!ok) all = false;
      console.log(`  ${ok ? '✅' : '❌'}  ${c.nome}${ok ? '' : ` → ${rows.length} linha(s): ${JSON.stringify(rows).slice(0, 200)}`}`);
    }
    console.log('═'.repeat(80));
    console.log(`  ${all ? '🟢 MODELO ÍNTEGRO — nenhum órfão, duplicata ou estado impossível' : '❌ INTEGRIDADE VIOLADA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
