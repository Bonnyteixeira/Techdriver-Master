import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-041 / P0-12 — cotação travada (quote_id + validade + preço). Uma linha
//  por estimativa emitida; o create da corrida consome a cotação (uma vez só)
//  e cobra o `total` travado nela. `fonte_rota` registra se a distância veio da
//  rota real (Google Routes) ou do fallback documentado (RN-042). Tabela por
//  tenant, com RLS desde o nascimento (mesmo helper da Fase C).
//  Em `corridas`: `cotacao_id` (de qual cotação a corrida nasceu) e
//  `valor_cotado` (o preço travado que a cobrança/reserva usa).
// ─────────────────────────────────────────────────────────────────────────────
// Posse: o passageiro só enxerga as próprias cotações (rls_posse).
const POLITICAS: PoliticaTabela[] = [{ tabela: 'corrida_cotacoes', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } }];

export class CorridaCotacoes1700000230000 implements MigrationInterface {
  name = 'CorridaCotacoes1700000230000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "corrida_cotacoes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "passageiro_id" uuid NULL,
        "solicitante_user_id" uuid NULL,
        "categoria_id" uuid NULL,
        "origem_lat" numeric(10,7) NOT NULL,
        "origem_lng" numeric(10,7) NOT NULL,
        "destino_lat" numeric(10,7) NOT NULL,
        "destino_lng" numeric(10,7) NOT NULL,
        "paradas" jsonb NOT NULL DEFAULT '[]',
        "service_option_ids" jsonb NOT NULL DEFAULT '[]',
        "cupom_codigo" varchar(30) NULL,
        "distancia_km" numeric(8,2) NOT NULL,
        "tempo_min" integer NOT NULL,
        "fonte_rota" varchar(30) NOT NULL,
        "tarifa_base" numeric(10,2) NOT NULL,
        "taxas_adicionais" numeric(10,2) NOT NULL,
        "total_servicos" numeric(10,2) NOT NULL,
        "desconto_cupom" numeric(10,2) NOT NULL DEFAULT 0,
        "total" numeric(10,2) NOT NULL,
        "expira_em" TIMESTAMPTZ NOT NULL,
        "consumida_em" TIMESTAMPTZ NULL,
        "corrida_id" uuid NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_corrida_cotacoes" PRIMARY KEY ("id"),
        CONSTRAINT "FK_corrida_cotacoes_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_corrida_cotacoes_passageiro" FOREIGN KEY ("passageiro_id") REFERENCES "passageiros"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_corrida_cotacoes_fonte_rota" CHECK ("fonte_rota" IN ('ROTA_REAL', 'ESTIMATIVA_LINHA_RETA')),
        CONSTRAINT "CHK_corrida_cotacoes_total" CHECK ("total" >= 0)
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_corrida_cotacoes_tenant" ON "corrida_cotacoes" ("tenant_id")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_corrida_cotacoes_expira_em" ON "corrida_cotacoes" ("expira_em") WHERE "consumida_em" IS NULL`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_corrida_cotacoes_corrida" ON "corrida_cotacoes" ("corrida_id") WHERE "corrida_id" IS NOT NULL`);
    await aplicarPoliticas(qr, POLITICAS);

    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "cotacao_id" uuid NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "valor_cotado" numeric(10,2) NULL`);
    await qr.query(`
      ALTER TABLE "corridas" ADD CONSTRAINT "FK_corridas_cotacao"
      FOREIGN KEY ("cotacao_id") REFERENCES "corrida_cotacoes"("id") ON DELETE SET NULL
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP CONSTRAINT IF EXISTS "FK_corridas_cotacao"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "valor_cotado"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "cotacao_id"`);
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "corrida_cotacoes"`);
  }
}
