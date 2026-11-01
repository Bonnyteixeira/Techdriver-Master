import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  F0-04 — origem do cadastro do motorista: AUTOCADASTRO (wizard do app) ou
//  PAINEL (cadastro administrativo da franquia/Matriz). Antes não havia como
//  distinguir os dois na análise. Linhas antigas ficam NULL (origem
//  desconhecida — não dá para inferir com segurança).
// ─────────────────────────────────────────────────────────────────────────────
export class MotoristaOrigem1700000194000 implements MigrationInterface {
  name = 'MotoristaOrigem1700000194000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "origem" varchar(20) NULL`);
    await qr.query(`ALTER TABLE "motoristas" DROP CONSTRAINT IF EXISTS "CHK_motoristas_origem"`);
    await qr.query(`ALTER TABLE "motoristas" ADD CONSTRAINT "CHK_motoristas_origem" CHECK ("origem" IS NULL OR "origem" IN ('AUTOCADASTRO', 'PAINEL'))`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" DROP CONSTRAINT IF EXISTS "CHK_motoristas_origem"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "origem"`);
  }
}
