import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-067 — gorjeta da corrida (100% ao motorista, fora da comissão). A
//  gorjeta tinha sido removida do app (RideCompletedScreen) por não existir
//  modelo nem repasse. Uma por corrida (UNIQUE corrida_id); valor com teto no
//  banco. RLS desde o nascimento: tenant + posse do passageiro.
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'gorjetas_corrida', posse: { coluna: 'passageiro_id', papel: 'PASSENGER' } }];

export class GorjetasCorrida1700000275000 implements MigrationInterface {
  name = 'GorjetasCorrida1700000275000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "gorjetas_corrida" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "corrida_id" uuid NOT NULL,
        "passageiro_id" uuid NOT NULL,
        "motorista_id" uuid NOT NULL,
        "valor" numeric(10,2) NOT NULL,
        "metodo" varchar(20) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'PENDENTE',
        "paga_at" TIMESTAMP NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_gorjetas_corrida" PRIMARY KEY ("id"),
        CONSTRAINT "FK_gorjetas_corrida_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_gorjetas_corrida_corrida" FOREIGN KEY ("corrida_id") REFERENCES "corridas"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_gorjetas_corrida_valor" CHECK ("valor" >= 1 AND "valor" <= 200),
        CONSTRAINT "CHK_gorjetas_corrida_metodo" CHECK ("metodo" IN ('CARTEIRA', 'PIX', 'CARTAO_CREDITO')),
        CONSTRAINT "CHK_gorjetas_corrida_status" CHECK ("status" IN ('PENDENTE', 'PAGA', 'FALHOU', 'CANCELADA'))
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_gorjetas_corrida_corrida" ON "gorjetas_corrida" ("corrida_id")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_gorjetas_corrida_motorista" ON "gorjetas_corrida" ("tenant_id", "motorista_id", "created_at")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_gorjetas_corrida_passageiro" ON "gorjetas_corrida" ("passageiro_id")`);
    await aplicarPoliticas(qr, POLITICAS);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "gorjetas_corrida"`);
  }
}
