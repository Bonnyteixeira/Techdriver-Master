import { MigrationInterface, QueryRunner } from 'typeorm';

// Suporte real ao card "Tempo Online" do Histórico do motorista (mobile) —
// ver DriverOnlineSession. `finalizado_at` nulo = sessão em aberto.
export class CreateDriverOnlineSessions1700000072000 implements MigrationInterface {
  name = 'CreateDriverOnlineSessions1700000072000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE driver_online_sessions (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id     UUID NOT NULL,
        motorista_id  UUID NOT NULL REFERENCES motoristas(id) ON DELETE CASCADE,
        iniciado_at   TIMESTAMP NOT NULL,
        finalizado_at TIMESTAMP NULL,
        created_at    TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_driver_online_sessions_motorista_iniciado ON driver_online_sessions (motorista_id, iniciado_at);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS driver_online_sessions;`);
  }
}
