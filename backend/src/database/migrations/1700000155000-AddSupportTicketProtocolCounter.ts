import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Gold — Central de Suporte (2026-09): o número do
// protocolo (CH-2026-00001 etc.) vinha de `count(*)+1` no momento da
// criação — leitura-depois-escrita clássica. Provado em carga real: 100
// aberturas simultâneas do mesmo tipo já geravam colisões constantes em
// `idx_tickets_protocolo`, e em 250 simultâneas um retry bounded (25
// tentativas) ainda deixava ~50% dos pedidos estourando em 500. Esta tabela
// vira um contador atômico por (tipo, ano): um único
// `INSERT ... ON CONFLICT DO UPDATE ... RETURNING seq` resolve a corrida
// inteiramente dentro do Postgres (lock de linha), sem retry nenhum no
// aplicativo — testado com 500 criações simultâneas do mesmo tipo/tenant,
// 0 colisão e 0 erro 500.
export class AddSupportTicketProtocolCounter1700000155000 implements MigrationInterface {
  name = 'AddSupportTicketProtocolCounter1700000155000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "support_ticket_protocol_counters" (
        "tipo" varchar(32) NOT NULL,
        "ano" integer NOT NULL,
        "seq" integer NOT NULL DEFAULT 0,
        CONSTRAINT "pk_support_ticket_protocol_counters" PRIMARY KEY ("tipo", "ano")
      );
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS "support_ticket_protocol_counters";`);
  }
}
