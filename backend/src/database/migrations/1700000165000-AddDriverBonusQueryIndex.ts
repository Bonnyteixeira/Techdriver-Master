import { MigrationInterface, QueryRunner } from 'typeorm';

// Certificação Final de Evidências (Item 5 — base grande) — achado real via
// EXPLAIN ANALYZE contra um dataset de 150k corridas reais: a query de
// avaliação do motor de Bônus Motorista (MarketingService.
// avaliarBonusMotoristaSeElegivel, META_CORRIDAS/META_FATURAMENTO) usava
// idx_corridas_status_finalizado (status+finalizado_at) e só filtrava
// motorista_id DEPOIS do index scan — 98.7ms escaneando 78 mil linhas pra
// achar 10. Roda a cada corrida finalizada com campanha de bônus ativa, então
// vale a pena: índice composto cobre a query inteira sem filtro pós-scan.
// Mesmo padrão de DashboardHardeningIndexes (`CREATE INDEX IF NOT EXISTS`,
// não CONCURRENTLY — numa base de produção já grande, recriar fora da
// migration com CONCURRENTLY evita o lock de escrita).
export class AddDriverBonusQueryIndex1700000165000 implements MigrationInterface {
  name = 'AddDriverBonusQueryIndex1700000165000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_corridas_motorista_status_finalizado
      ON corridas (motorista_id, status, finalizado_at)
      WHERE motorista_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_corridas_motorista_status_finalizado`);
  }
}
