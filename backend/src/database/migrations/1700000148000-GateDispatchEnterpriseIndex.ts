import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Enterprise Central de Despacho — Critério 11 (performance). A nova
// query de CorridasService.corridasHojePorMotorista() (Fila Rotativa,
// critério MENOS_CORRIDAS_DIA) filtra por tenant_id + motorista_id IS NOT
// NULL + created_at >= hoje, agrupando por motorista_id. Nos dados reais
// atuais (tenant mais cheio: 120 corridas) o planner já escolhe um Index
// Scan (IDX_corridas_created_at ou idx_corridas_tenant_status_created,
// ambos sub-ms — confirmado via EXPLAIN ANALYZE ao vivo), mas nenhum índice
// cobre exatamente as 3 colunas juntas — em escala nacional (milhares de
// corridas/dia por tenant) o Index Scan por created_at sozinho recheca cada
// linha contra tenant_id/motorista_id, ficando cada vez menos seletivo. Este
// índice parcial cobre a query exata sem inflar o índice com linhas
// motorista_id NULL (corridas nunca despachadas).
export class GateDispatchEnterpriseIndex1700000148000 implements MigrationInterface {
  name = 'GateDispatchEnterpriseIndex1700000148000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_tenant_motorista_created
      ON corridas (tenant_id, created_at) WHERE motorista_id IS NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_tenant_motorista_created`);
  }
}
