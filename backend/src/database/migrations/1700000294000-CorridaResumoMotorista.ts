import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  TELA-32 / F6-07 (Etapa 6) — resumo da corrida para o motorista: o
//  fechamento passa a gravar o percentual de comissão e o modelo de cobrança
//  efetivamente aplicados (RN-065), para o resumo reabrível mostrar linhas
//  que somam o total, o cupom e o % do modelo. Só colunas aditivas.
// ─────────────────────────────────────────────────────────────────────────────
export class CorridaResumoMotorista1700000294000 implements MigrationInterface {
  name = 'CorridaResumoMotorista1700000294000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "comissao_percentual" DECIMAL(6,2) NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "modelo_cobranca" VARCHAR(50) NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "modelo_cobranca"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "comissao_percentual"`);
  }
}
