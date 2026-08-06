import { MigrationInterface, QueryRunner } from 'typeorm';

// Card 02 — Corrida Aceita. Log real das "Mensagens Rápidas" que o motorista
// envia pro passageiro (Estou chegando / Chego em alguns minutos / Estou no
// local). Unidirecional por decisão de escopo: o Passageiro ainda não tem
// autenticação própria no backend (sem vínculo com `users`, sem
// /passengers/register real) — fica para uma próxima etapa. A escrita aqui é
// 100% real (nunca simulada); só não existe ainda quem leia do outro lado.
export class CreateCorridaMensagens1700000066000 implements MigrationInterface {
  name = 'CreateCorridaMensagens1700000066000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE corrida_mensagens (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        corrida_id   UUID NOT NULL REFERENCES corridas(id) ON DELETE CASCADE,
        motorista_id UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        texto        VARCHAR NOT NULL,
        created_at   TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_corrida_mensagens_corrida_id ON corrida_mensagens (corrida_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS corrida_mensagens;`);
  }
}
