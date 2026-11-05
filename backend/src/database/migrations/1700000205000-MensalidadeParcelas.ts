import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  MEN-03 / MEN-08 — mensalidade do motorista cobrada pelo Motor de
//  Roteamento, uma cobrança (boleto/Pix) por PARCELA. Cada ciclo da
//  assinatura gera `installments` parcelas com vencimento escalonado e valor
//  calculado no servidor (plano + custo do boleto do gateway, se a franquia
//  repassa o custo). A cobrança em si vive em `payments` (referencia_tipo
//  MENSALIDADE, referencia_id = parcela); a baixa só por webhook assinado ou
//  consulta ao gateway (MEN-04).
//
//  `tenant_payment_providers.custo_boleto` — tarifa do boleto no gateway,
//  cadastrada no painel (Plataforma & Integrações → gateway); é o valor somado
//  à parcela quando o plano tem `boletoRepasseCustos=true` (nunca vem do app).
//
//  RLS desde o nascimento: tenant + posse do motorista.
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'driver_subscription_installments', posse: { coluna: 'driver_id', papel: 'DRIVER' } }];

export class MensalidadeParcelas1700000205000 implements MigrationInterface {
  name = 'MensalidadeParcelas1700000205000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "driver_subscription_installments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "subscription_id" uuid NOT NULL,
        "driver_id" uuid NOT NULL,
        "ciclo" smallint NOT NULL DEFAULT 1,
        "numero" smallint NOT NULL,
        "total_parcelas" smallint NOT NULL,
        "meio" varchar(10) NOT NULL,
        "valor" numeric(10,2) NOT NULL,
        "custo_boleto" numeric(10,2) NOT NULL DEFAULT 0,
        "vencimento" date NOT NULL,
        "status" varchar(12) NOT NULL DEFAULT 'PENDENTE',
        "payment_id" uuid NULL,
        "paid_at" TIMESTAMP NULL,
        "ultimo_erro" varchar(500) NULL,
        "proxima_tentativa_em" TIMESTAMP NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_driver_subscription_installments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_dsi_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_dsi_subscription" FOREIGN KEY ("subscription_id") REFERENCES "driver_subscriptions"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_dsi_status" CHECK ("status" IN ('PENDENTE', 'PAGA', 'ATRASADA', 'CANCELADA')),
        CONSTRAINT "CHK_dsi_meio" CHECK ("meio" IN ('BOLETO', 'PIX', 'CREDITO', 'DEBITO')),
        CONSTRAINT "CHK_dsi_valores" CHECK ("valor" > 0 AND "custo_boleto" >= 0 AND "numero" >= 1 AND "numero" <= "total_parcelas")
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_dsi_sub_ciclo_numero" ON "driver_subscription_installments" ("subscription_id", "ciclo", "numero")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_dsi_driver" ON "driver_subscription_installments" ("driver_id", "vencimento")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_dsi_tenant_status" ON "driver_subscription_installments" ("tenant_id", "status", "vencimento")`);
    await aplicarPoliticas(qr, POLITICAS);
    await qr.query(`ALTER TABLE "tenant_payment_providers" ADD COLUMN IF NOT EXISTS "custo_boleto" numeric(10,2) NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "tenant_payment_providers" DROP COLUMN IF EXISTS "custo_boleto"`);
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "driver_subscription_installments"`);
  }
}
