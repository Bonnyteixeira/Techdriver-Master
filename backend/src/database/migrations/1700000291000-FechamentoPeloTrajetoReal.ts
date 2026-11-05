import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-10 / RN-042 (fechamento) / T-05 (Etapa 6) — valor final pelo trajeto
//  real medido no servidor.
//   • corrida_cotacoes.acrescimo_percentual / acrescimo_fixo — a dinâmica
//     vigente na cotação; o fechamento reaproveita a mesma (preço travado).
//   • corridas.fonte_distancia_fechamento — TRILHA_GPS | ROTA_REAL |
//     ESTIMATIVA_LINHA_RETA; corridas.criterio_valor_final — COTACAO |
//     TRAJETO_REAL | SEM_COTACAO. Só aditivas, nulas para o histórico.
// ─────────────────────────────────────────────────────────────────────────────
export class FechamentoPeloTrajetoReal1700000291000 implements MigrationInterface {
  name = 'FechamentoPeloTrajetoReal1700000291000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corrida_cotacoes" ADD COLUMN IF NOT EXISTS "acrescimo_percentual" DECIMAL(8,4) NULL`);
    await qr.query(`ALTER TABLE "corrida_cotacoes" ADD COLUMN IF NOT EXISTS "acrescimo_fixo" DECIMAL(10,2) NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "fonte_distancia_fechamento" VARCHAR(30) NULL`);
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "criterio_valor_final" VARCHAR(20) NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "criterio_valor_final"`);
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "fonte_distancia_fechamento"`);
    await qr.query(`ALTER TABLE "corrida_cotacoes" DROP COLUMN IF EXISTS "acrescimo_fixo"`);
    await qr.query(`ALTER TABLE "corrida_cotacoes" DROP COLUMN IF EXISTS "acrescimo_percentual"`);
  }
}
