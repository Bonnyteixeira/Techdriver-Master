import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  F5-05 / P2-01 — chat da corrida nos dois sentidos. Antes só existia a
//  Mensagem Rápida do motorista (corrida_mensagens, textos fixos, sem
//  tenant_id). RLS desde o nascimento: isolamento por tenant; a posse
//  (passageiro dono / motorista atribuído) é checada no service, como no
//  detalhe da corrida — a conversa é dos DOIS papéis.
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'corrida_chat_mensagens' }];

export class CorridaChatMensagens1700000262000 implements MigrationInterface {
  name = 'CorridaChatMensagens1700000262000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "corrida_chat_mensagens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "corrida_id" uuid NOT NULL,
        "autor_papel" varchar(12) NOT NULL,
        "autor_user_id" uuid NOT NULL,
        "texto" varchar(500) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_corrida_chat_mensagens" PRIMARY KEY ("id"),
        CONSTRAINT "FK_corrida_chat_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_corrida_chat_corrida" FOREIGN KEY ("corrida_id") REFERENCES "corridas"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_corrida_chat_papel" CHECK ("autor_papel" IN ('PASSAGEIRO', 'MOTORISTA')),
        CONSTRAINT "CHK_corrida_chat_texto" CHECK (length(btrim("texto")) > 0)
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_corrida_chat_corrida_created" ON "corrida_chat_mensagens" ("corrida_id", "created_at")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_corrida_chat_tenant" ON "corrida_chat_mensagens" ("tenant_id")`);
    await aplicarPoliticas(qr, POLITICAS);
  }

  async down(qr: QueryRunner): Promise<void> {
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "corrida_chat_mensagens"`);
  }
}
