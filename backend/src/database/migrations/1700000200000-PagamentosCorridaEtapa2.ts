import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  Etapa 2 (pagamentos da corrida pelo Motor de Roteamento — D2/D3).
//
//  payments_status_enum ganha:
//    AUTORIZADO        CAP-04 — cartão pré-autorizado, aguardando a captura no fim
//    ESTORNO_PENDENTE  P0-05 / RN-052 — estorno que falhou no gateway (retry pelo worker)
//    ESTORNADO_PARCIAL CAP-05 — parte do valor devolvida
//    EXPIRADO          P0-07 / CAP-14 — Pix pós-pago que venceu sem pagamento
//  corridas_pagamento_status_enum ganha ESTORNO_PENDENTE (status da corrida
//  sincronizado com o do pagamento, RN-052).
//
//  payments ganha valores de autorização/captura/estorno, validade do Pix,
//  cartão escolhido, tentativas (chave de idempotência por tentativa — RN-051)
//  e as colunas do worker de conciliação/estorno.
//
//  webhook_events (RN-051 / T-08): deduplicação de webhook por (provedor,
//  id do evento) — reentrega do gateway nunca reaplica efeito. Sem tenant_id
//  (o webhook chega antes de se saber o tenant; só o contexto de rede grava).
//
//  idempotency_keys (RN-051 / T-04): `Idempotency-Key` da criação da corrida —
//  retry do app com a mesma chave devolve a MESMA corrida. Por tenant, com RLS.
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'idempotency_keys' }];

const NOVOS_STATUS_PAGAMENTO = ['AUTORIZADO', 'ESTORNO_PENDENTE', 'ESTORNADO_PARCIAL', 'EXPIRADO'];

export class PagamentosCorridaEtapa21700000200000 implements MigrationInterface {
  name = 'PagamentosCorridaEtapa21700000200000';

  async up(qr: QueryRunner): Promise<void> {
    for (const v of NOVOS_STATUS_PAGAMENTO) {
      await qr.query(`ALTER TYPE "payments_status_enum" ADD VALUE IF NOT EXISTS '${v}'`);
    }
    await qr.query(`ALTER TYPE "corridas_pagamento_status_enum" ADD VALUE IF NOT EXISTS 'ESTORNO_PENDENTE'`);

    await qr.query(`
      ALTER TABLE "payments"
        ADD COLUMN IF NOT EXISTS "valor_autorizado" numeric(10,2) NULL,
        ADD COLUMN IF NOT EXISTS "valor_capturado" numeric(10,2) NULL,
        ADD COLUMN IF NOT EXISTS "valor_estornado" numeric(10,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "captura_pendente_valor" numeric(10,2) NULL,
        ADD COLUMN IF NOT EXISTS "pix_expira_em" TIMESTAMP NULL,
        ADD COLUMN IF NOT EXISTS "cartao_id" uuid NULL,
        ADD COLUMN IF NOT EXISTS "tentativas" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "estorno_tentativas" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "estorno_valor_pendente" numeric(10,2) NULL,
        ADD COLUMN IF NOT EXISTS "estorno_proxima_tentativa_em" TIMESTAMP NULL,
        ADD COLUMN IF NOT EXISTS "conciliar_apos" TIMESTAMP NULL,
        ADD COLUMN IF NOT EXISTS "ultimo_erro" varchar(500) NULL,
        ADD COLUMN IF NOT EXISTS "external_ids_anteriores" jsonb NOT NULL DEFAULT '[]'::jsonb
    `);
    // Workers (expiração do Pix, retry de estorno, conciliação) varrem só as
    // linhas com trabalho pendente — índices parciais pequenos.
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_payments_pix_expira" ON "payments" ("pix_expira_em") WHERE "pix_expira_em" IS NOT NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_payments_estorno_retry" ON "payments" ("estorno_proxima_tentativa_em") WHERE "estorno_proxima_tentativa_em" IS NOT NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_payments_conciliar" ON "payments" ("conciliar_apos") WHERE "conciliar_apos" IS NOT NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_payments_passenger_method" ON "payments" ("passenger_id", "method")`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS "webhook_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "provider" varchar(40) NOT NULL,
        "event_id" varchar(200) NOT NULL,
        "tenant_payment_provider_id" uuid NULL,
        "resultado" varchar(40) NULL,
        "recebido_em" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_webhook_events" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_webhook_events_provider_event" UNIQUE ("provider", "event_id")
      )
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS "idempotency_keys" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "escopo" varchar(40) NOT NULL,
        "chave" varchar(200) NOT NULL,
        "recurso_id" uuid NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_idempotency_keys" PRIMARY KEY ("id"),
        CONSTRAINT "FK_idempotency_keys_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "UQ_idempotency_keys_usuario_escopo_chave" UNIQUE ("user_id", "escopo", "chave")
      )
    `);
    await aplicarPoliticas(qr, POLITICAS);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "idempotency_keys"`);
    await qr.query(`DROP TABLE IF EXISTS "webhook_events"`);

    await qr.query(`DROP INDEX IF EXISTS "IDX_payments_passenger_method"`);
    await qr.query(`DROP INDEX IF EXISTS "IDX_payments_conciliar"`);
    await qr.query(`DROP INDEX IF EXISTS "IDX_payments_estorno_retry"`);
    await qr.query(`DROP INDEX IF EXISTS "IDX_payments_pix_expira"`);
    await qr.query(`
      ALTER TABLE "payments"
        DROP COLUMN IF EXISTS "external_ids_anteriores",
        DROP COLUMN IF EXISTS "ultimo_erro",
        DROP COLUMN IF EXISTS "conciliar_apos",
        DROP COLUMN IF EXISTS "estorno_proxima_tentativa_em",
        DROP COLUMN IF EXISTS "estorno_valor_pendente",
        DROP COLUMN IF EXISTS "estorno_tentativas",
        DROP COLUMN IF EXISTS "tentativas",
        DROP COLUMN IF EXISTS "cartao_id",
        DROP COLUMN IF EXISTS "pix_expira_em",
        DROP COLUMN IF EXISTS "captura_pendente_valor",
        DROP COLUMN IF EXISTS "valor_estornado",
        DROP COLUMN IF EXISTS "valor_capturado",
        DROP COLUMN IF EXISTS "valor_autorizado"
    `);

    // Postgres não remove valor de enum: recria o tipo com os valores antigos,
    // convertendo os novos para o equivalente mais próximo do modelo anterior.
    await qr.query(`ALTER TYPE "payments_status_enum" RENAME TO "payments_status_enum_etapa2"`);
    await qr.query(`CREATE TYPE "payments_status_enum" AS ENUM ('PENDENTE','PROCESSANDO','APROVADO','RECUSADO','ESTORNADO','CANCELADO')`);
    await qr.query(`ALTER TABLE "payments" ALTER COLUMN "status" DROP DEFAULT`);
    await qr.query(`
      ALTER TABLE "payments" ALTER COLUMN "status" TYPE "payments_status_enum" USING (
        CASE "status"::text
          WHEN 'AUTORIZADO' THEN 'PROCESSANDO'
          WHEN 'ESTORNO_PENDENTE' THEN 'APROVADO'
          WHEN 'ESTORNADO_PARCIAL' THEN 'APROVADO'
          WHEN 'EXPIRADO' THEN 'CANCELADO'
          ELSE "status"::text
        END
      )::"payments_status_enum"
    `);
    await qr.query(`ALTER TABLE "payments" ALTER COLUMN "status" SET DEFAULT 'PENDENTE'`);
    await qr.query(`DROP TYPE "payments_status_enum_etapa2"`);

    await qr.query(`ALTER TYPE "corridas_pagamento_status_enum" RENAME TO "corridas_pagamento_status_enum_etapa2"`);
    await qr.query(`CREATE TYPE "corridas_pagamento_status_enum" AS ENUM ('PENDENTE','APROVADO','RECUSADO','ESTORNADO')`);
    await qr.query(`ALTER TABLE "corridas" ALTER COLUMN "pagamento_status" DROP DEFAULT`);
    await qr.query(`
      ALTER TABLE "corridas" ALTER COLUMN "pagamento_status" TYPE "corridas_pagamento_status_enum" USING (
        CASE "pagamento_status"::text WHEN 'ESTORNO_PENDENTE' THEN 'APROVADO' ELSE "pagamento_status"::text END
      )::"corridas_pagamento_status_enum"
    `);
    await qr.query(`ALTER TABLE "corridas" ALTER COLUMN "pagamento_status" SET DEFAULT 'PENDENTE'`);
    await qr.query(`DROP TYPE "corridas_pagamento_status_enum_etapa2"`);
  }
}
