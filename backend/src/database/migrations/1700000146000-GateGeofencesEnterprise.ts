import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Cercas Geográficas — Critério 10/11 (performance / escalabilidade).
//
// O motor de regras operacionais (GeofenceRulesService, Critério 6) roda a cada
// criação/início/fim de corrida e faz:
//   SELECT ... FROM geofences WHERE status='Ativa' AND (tenant_id = $1 OR tenant_id IS NULL)
// O único índice existente era `IDX_geofences_tenant_id` (tenant_id puro) — sob
// 100k cercas isso vira Bitmap Heap Scan recheca status linha a linha. Idem a
// listagem (`WHERE tenant_id ... ORDER BY created_at DESC`).
export class GateGeofencesEnterprise1700000146000 implements MigrationInterface {
  name = 'GateGeofencesEnterprise1700000146000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    // Caminho quente do motor de regras: cercas ATIVAS do tenant.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_geofences_tenant_ativa
      ON geofences (tenant_id) WHERE status = 'Ativa'`);
    // Cercas de REDE ATIVAS (tenant_id NULL) — subconjunto pequeno, índice próprio.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_geofences_rede_ativa
      ON geofences (created_at DESC) WHERE status = 'Ativa' AND tenant_id IS NULL`);
    // Listagem: ordena por created_at DESC dentro do tenant.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_geofences_tenant_created
      ON geofences (tenant_id, created_at DESC)`);
    // Listagem das cercas de rede (qualquer status) para a tela dedicada.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_geofences_rede
      ON geofences (created_at DESC) WHERE tenant_id IS NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS idx_geofences_tenant_ativa`);
    await qr.query(`DROP INDEX IF EXISTS idx_geofences_rede_ativa`);
    await qr.query(`DROP INDEX IF EXISTS idx_geofences_tenant_created`);
    await qr.query(`DROP INDEX IF EXISTS idx_geofences_rede`);
  }
}
