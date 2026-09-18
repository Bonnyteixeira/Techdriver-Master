import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Enterprise Tarifas Dinâmicas — índices do caminho quente.
//
// `DynamicFaresService.calcularAcrescimoTotal` roda a CADA fechamento de
// corrida: WHERE tenant_id = ? AND status = 'ATIVO' AND aplicacao IN (...)
// AND dias @> '["<dia>"]'. O índice antigo (só tenant_id) forçava filtrar
// status/aplicacao/dia na heap. Com uma franquia acumulando milhares de
// regras isso hidratava milhares de linhas por corrida.
//
//  · idx composto parcial (tenant_id, status) WHERE status='ATIVO' — só as
//    regras que o motor realmente lê.
//  · GIN em `dias` (jsonb_path_ops) — torna `dias @> [...]` uma busca de índice.
export class GateDynamicFaresHotPathIndexes1700000140000 implements MigrationInterface {
  name = 'GateDynamicFaresHotPathIndexes1700000140000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(
      `CREATE INDEX IF NOT EXISTS idx_dynamic_fare_rules_tenant_ativo
       ON dynamic_fare_rules (tenant_id) WHERE status = 'ATIVO'`,
    );
    await qr.query(
      `CREATE INDEX IF NOT EXISTS idx_dynamic_fare_rules_dias_gin
       ON dynamic_fare_rules USING gin (dias jsonb_path_ops)`,
    );
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS idx_dynamic_fare_rules_tenant_ativo`);
    await qr.query(`DROP INDEX IF EXISTS idx_dynamic_fare_rules_dias_gin`);
  }
}
