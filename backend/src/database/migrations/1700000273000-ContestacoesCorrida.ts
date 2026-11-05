import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  P1-09 / RN-068 — contestação de valor da corrida. Antes o único caminho era
//  o estorno total feito pelo admin no módulo Pagamentos. Uma contestação por
//  corrida (UNIQUE corrida_id). RLS desde o nascimento: tenant + posse do
//  passageiro (o passageiro só lê as próprias).
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'contestacoes_corrida', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } }];

export class ContestacoesCorrida1700000273000 implements MigrationInterface {
  name = 'ContestacoesCorrida1700000273000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "contestacoes_corrida" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "corrida_id" uuid NOT NULL,
        "passageiro_id" uuid NOT NULL,
        "aberta_por" uuid NOT NULL,
        "motivo" varchar(30) NOT NULL,
        "descricao" text NOT NULL,
        "valor_corrida" numeric(10,2) NOT NULL,
        "valor_contestado" numeric(10,2) NULL,
        "status" varchar(20) NOT NULL DEFAULT 'ABERTA',
        "resposta" text NULL,
        "valor_reembolso" numeric(10,2) NULL,
        "parte_motorista" numeric(10,2) NULL,
        "parte_franquia" numeric(10,2) NULL,
        "decidida_por" uuid NULL,
        "decidida_at" TIMESTAMP NULL,
        "reembolsada_at" TIMESTAMP NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_contestacoes_corrida" PRIMARY KEY ("id"),
        CONSTRAINT "FK_contestacoes_corrida_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_contestacoes_corrida_corrida" FOREIGN KEY ("corrida_id") REFERENCES "corridas"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_contestacoes_corrida_status" CHECK ("status" IN ('ABERTA', 'EM_ANALISE', 'PROCEDENTE', 'IMPROCEDENTE')),
        CONSTRAINT "CHK_contestacoes_corrida_valores" CHECK (
          "valor_corrida" > 0
          AND ("valor_contestado" IS NULL OR ("valor_contestado" > 0 AND "valor_contestado" <= "valor_corrida"))
          AND ("valor_reembolso" IS NULL OR ("valor_reembolso" > 0 AND "valor_reembolso" <= "valor_corrida"))
        )
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_contestacoes_corrida_corrida" ON "contestacoes_corrida" ("corrida_id")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_contestacoes_corrida_tenant_status" ON "contestacoes_corrida" ("tenant_id", "status", "created_at")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_contestacoes_corrida_passageiro" ON "contestacoes_corrida" ("passageiro_id")`);
    await aplicarPoliticas(qr, POLITICAS);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "contestacoes_corrida"`);
  }
}
