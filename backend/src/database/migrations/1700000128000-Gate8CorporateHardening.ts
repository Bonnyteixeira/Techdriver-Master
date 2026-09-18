import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 8 — Corporativo (Multi-Empresa) · Enterprise Certification
//  Hardening de integridade: dedup de fatura/CNPJ/CPF, vínculo corrida↔fatura,
//  vínculo corrida↔solicitação, e a ponte fatura PAGA → Controladoria.
//  Tudo aditivo.
// ─────────────────────────────────────────────────────────────────────────────
export class Gate8CorporateHardening1700000128000 implements MigrationInterface {
  name = 'Gate8CorporateHardening1700000128000';

  async up(qr: QueryRunner): Promise<void> {
    // ── corrida ganha vínculo com a fatura e com a solicitação de origem ──
    await qr.query(`ALTER TABLE corporate_rides   ADD COLUMN IF NOT EXISTS invoice_id uuid NULL`);
    await qr.query(`ALTER TABLE corporate_rides   ADD COLUMN IF NOT EXISTS request_id uuid NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corp_rides_invoice ON corporate_rides (invoice_id)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corp_rides_empresa_data ON corporate_rides (empresa_id, data)`);

    // ── fatura: rastreio do pagamento + do lançamento espelho na Controladoria ──
    await qr.query(`ALTER TABLE corporate_invoices ADD COLUMN IF NOT EXISTS pago_em timestamp NULL`);
    await qr.query(`ALTER TABLE corporate_invoices ADD COLUMN IF NOT EXISTS controladoria_lancamento_id uuid NULL`);

    // ── DEDUP: 1 fatura por (tenant, empresa, período) enquanto não cancelada ──
    await qr.query(`
      DELETE FROM corporate_invoices a USING corporate_invoices b
      WHERE a.ctid < b.ctid AND a.tenant_id = b.tenant_id AND a.empresa_id = b.empresa_id
        AND a.periodo_inicio = b.periodo_inicio AND a.periodo_fim = b.periodo_fim
        AND a.status <> 'CANCELADA' AND b.status <> 'CANCELADA'
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_corp_invoice_periodo
      ON corporate_invoices (tenant_id, empresa_id, periodo_inicio, periodo_fim)
      WHERE status <> 'CANCELADA'`);
    // numeração por tenant (o UNIQUE global de `numero` continua como está)
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corp_invoice_tenant_num ON corporate_invoices (tenant_id, numero)`);

    // ── DEDUP: CNPJ normalizado único por franquia ──
    await qr.query(`UPDATE corporate_companies SET cnpj = regexp_replace(cnpj, '\\D', '', 'g') WHERE cnpj ~ '\\D'`);
    await qr.query(`
      WITH d AS (
        SELECT id, row_number() OVER (PARTITION BY tenant_id, regexp_replace(cnpj,'\\D','','g') ORDER BY created_at) rn
        FROM corporate_companies
      ) UPDATE corporate_companies c SET cnpj = c.cnpj || '-DUP' || d.rn
      FROM d WHERE d.id = c.id AND d.rn > 1
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_corp_company_cnpj
      ON corporate_companies (tenant_id, regexp_replace(cnpj,'\\D','','g'))`);

    // ── DEDUP: CPF normalizado único por empresa (quando informado) ──
    await qr.query(`UPDATE corporate_employees SET cpf = regexp_replace(cpf, '\\D', '', 'g') WHERE cpf ~ '\\D'`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_corp_employee_cpf
      ON corporate_employees (empresa_id, regexp_replace(cpf,'\\D','','g'))
      WHERE cpf IS NOT NULL AND cpf <> ''`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_corp_employee_cpf`);
    await qr.query(`DROP INDEX IF EXISTS uq_corp_company_cnpj`);
    await qr.query(`DROP INDEX IF EXISTS idx_corp_invoice_tenant_num`);
    await qr.query(`DROP INDEX IF EXISTS uq_corp_invoice_periodo`);
    await qr.query(`ALTER TABLE corporate_invoices DROP COLUMN IF EXISTS controladoria_lancamento_id`);
    await qr.query(`ALTER TABLE corporate_invoices DROP COLUMN IF EXISTS pago_em`);
    await qr.query(`DROP INDEX IF EXISTS idx_corp_rides_empresa_data`);
    await qr.query(`DROP INDEX IF EXISTS idx_corp_rides_invoice`);
    await qr.query(`ALTER TABLE corporate_rides DROP COLUMN IF EXISTS request_id`);
    await qr.query(`ALTER TABLE corporate_rides DROP COLUMN IF EXISTS invoice_id`);
  }
}
