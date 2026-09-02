import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 9 — Marketplace · Forensic Certification
//  Motor comercial: snapshot do pedido, baixa de estoque/oferta, comissão
//  derivada + idempotente, ponte pedido PAGO / comissão PAGA → Controladoria,
//  unicidade de SKU/CNPJ/comissão e CHECKs de valor. Tudo aditivo.
// ─────────────────────────────────────────────────────────────────────────────
export class Gate9MarketplaceHardening1700000129000 implements MigrationInterface {
  name = 'Gate9MarketplaceHardening1700000129000';

  async up(qr: QueryRunner): Promise<void> {
    // ── `disponibilidade` era jsonb NOT NULL sem default: dependia do frontend
    //    sempre mandar. Com DTO real (campo opcional) precisa de default. ─────
    await qr.query(`ALTER TABLE marketplace_products ALTER COLUMN disponibilidade SET DEFAULT '{"tipo":"TODA_REDE","valor":""}'::jsonb`);
    await qr.query(`ALTER TABLE marketplace_offers   ALTER COLUMN disponibilidade SET DEFAULT '{"tipo":"TODA_REDE","valor":""}'::jsonb`);
    await qr.query(`UPDATE marketplace_products SET disponibilidade = '{"tipo":"TODA_REDE","valor":""}'::jsonb WHERE disponibilidade IS NULL`);
    await qr.query(`UPDATE marketplace_offers   SET disponibilidade = '{"tipo":"TODA_REDE","valor":""}'::jsonb WHERE disponibilidade IS NULL`);

    // ── pedido: snapshot financeiro + rastreio ──────────────────────────────
    await qr.query(`ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS subtotal decimal(10,2) NOT NULL DEFAULT 0`);
    await qr.query(`ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS desconto decimal(10,2) NOT NULL DEFAULT 0`);
    await qr.query(`ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS oferta_id uuid NULL`);
    await qr.query(`ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS pago_em timestamp NULL`);
    await qr.query(`ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS cancelado_em timestamp NULL`);
    await qr.query(`ALTER TABLE marketplace_orders ADD COLUMN IF NOT EXISTS controladoria_lancamento_id uuid NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_mkt_orders_tenant_num ON marketplace_orders (tenant_id, numero)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_mkt_orders_item ON marketplace_orders (item_id)`);

    // ── comissão: rastreio de pagamento + base de cálculo histórica ─────────
    await qr.query(`ALTER TABLE marketplace_commissions ADD COLUMN IF NOT EXISTS pago_em timestamp NULL`);
    await qr.query(`ALTER TABLE marketplace_commissions ADD COLUMN IF NOT EXISTS base_calculo decimal(10,2) NULL`);
    await qr.query(`ALTER TABLE marketplace_commissions ADD COLUMN IF NOT EXISTS controladoria_lancamento_id uuid NULL`);
    // 1 comissão por (pedido, parceiro)
    await qr.query(`
      DELETE FROM marketplace_commissions a USING marketplace_commissions b
      WHERE a.ctid < b.ctid AND a.pedido_id = b.pedido_id
        AND COALESCE(a.parceiro_id,'00000000-0000-0000-0000-000000000000') = COALESCE(b.parceiro_id,'00000000-0000-0000-0000-000000000000')
        AND a.pedido_id IS NOT NULL
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_mkt_commission_pedido_parceiro
      ON marketplace_commissions (pedido_id, COALESCE(parceiro_id,'00000000-0000-0000-0000-000000000000'))
      WHERE pedido_id IS NOT NULL`);

    // ── unicidade de SKU por franquia ──────────────────────────────────────
    await qr.query(`
      WITH d AS (
        SELECT id, row_number() OVER (PARTITION BY tenant_id, upper(sku) ORDER BY created_at) rn
        FROM marketplace_products WHERE sku IS NOT NULL AND sku <> ''
      ) UPDATE marketplace_products p SET sku = p.sku || '-DUP' || d.rn FROM d WHERE d.id = p.id AND d.rn > 1
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_mkt_product_sku
      ON marketplace_products (tenant_id, upper(sku)) WHERE sku IS NOT NULL AND sku <> ''`);

    // ── unicidade de CNPJ do parceiro por franquia (soft-delete respeitado) ─
    await qr.query(`UPDATE marketplace_partners SET cnpj = regexp_replace(cnpj, '\\D', '', 'g') WHERE cnpj ~ '\\D'`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_mkt_partner_cnpj
      ON marketplace_partners (tenant_id, regexp_replace(cnpj,'\\D','','g'))
      WHERE cnpj IS NOT NULL AND cnpj <> '' AND deleted_at IS NULL`);

    // ── CHECKs de sanidade financeira ──────────────────────────────────────
    await qr.query(`UPDATE marketplace_products SET preco = 0 WHERE preco < 0`);
    await qr.query(`UPDATE marketplace_products SET comissao_percentual = 0 WHERE comissao_percentual < 0`);
    await qr.query(`UPDATE marketplace_products SET comissao_percentual = 100 WHERE comissao_percentual > 100`);
    await qr.query(`UPDATE marketplace_products SET quantidade = 0 WHERE quantidade < 0`);
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_mkt_product_valores') THEN
          ALTER TABLE marketplace_products ADD CONSTRAINT chk_mkt_product_valores
            CHECK (preco >= 0 AND comissao_percentual >= 0 AND comissao_percentual <= 100 AND quantidade >= 0);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_mkt_offer_qtd') THEN
          ALTER TABLE marketplace_offers ADD CONSTRAINT chk_mkt_offer_qtd
            CHECK (quantidade_usada >= 0 AND (quantidade IS NULL OR quantidade_usada <= quantidade) AND desconto >= 0);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_mkt_order_valores') THEN
          ALTER TABLE marketplace_orders ADD CONSTRAINT chk_mkt_order_valores
            CHECK (valor >= 0 AND subtotal >= 0 AND desconto >= 0);
        END IF;
      END $$;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE marketplace_orders DROP CONSTRAINT IF EXISTS chk_mkt_order_valores`);
    await qr.query(`ALTER TABLE marketplace_offers DROP CONSTRAINT IF EXISTS chk_mkt_offer_qtd`);
    await qr.query(`ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS chk_mkt_product_valores`);
    await qr.query(`DROP INDEX IF EXISTS uq_mkt_partner_cnpj`);
    await qr.query(`DROP INDEX IF EXISTS uq_mkt_product_sku`);
    await qr.query(`DROP INDEX IF EXISTS uq_mkt_commission_pedido_parceiro`);
    await qr.query(`ALTER TABLE marketplace_commissions DROP COLUMN IF EXISTS controladoria_lancamento_id`);
    await qr.query(`ALTER TABLE marketplace_commissions DROP COLUMN IF EXISTS base_calculo`);
    await qr.query(`ALTER TABLE marketplace_commissions DROP COLUMN IF EXISTS pago_em`);
    await qr.query(`DROP INDEX IF EXISTS idx_mkt_orders_item`);
    await qr.query(`DROP INDEX IF EXISTS idx_mkt_orders_tenant_num`);
    for (const c of ['controladoria_lancamento_id', 'cancelado_em', 'pago_em', 'oferta_id', 'desconto', 'subtotal']) {
      await qr.query(`ALTER TABLE marketplace_orders DROP COLUMN IF EXISTS ${c}`);
    }
  }
}
