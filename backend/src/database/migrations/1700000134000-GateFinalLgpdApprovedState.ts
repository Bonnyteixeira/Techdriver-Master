import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE FINAL (Zero Ressalvas) — LGPD, ressalva 02.
//  Novo valor `APROVADO` no enum de status — máquina de estados formal
//  (PENDENTE → EM_ANDAMENTO → APROVADO → CONCLUIDO, RECUSADO a qualquer
//  momento antes de CONCLUIDO). export/anonymize passam a exigir APROVADO.
//  Aditivo: nenhuma linha existente muda de valor, PostgreSQL não suporta
//  DROP VALUE (mesma limitação já documentada em 1700000046000).
// ─────────────────────────────────────────────────────────────────────────────
export class GateFinalLgpdApprovedState1700000134000 implements MigrationInterface {
  name = 'GateFinalLgpdApprovedState1700000134000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE lgpd_requests_status_enum ADD VALUE IF NOT EXISTS 'APROVADO';`);
  }

  async down(_qr: QueryRunner): Promise<void> {
    // Postgres não suporta DROP VALUE — sem down real.
  }
}
