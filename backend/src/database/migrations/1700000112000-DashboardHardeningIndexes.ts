import { MigrationInterface, QueryRunner } from 'typeorm';

// Sprint de Hardening do Dashboard Corporativo — Etapa 16.
// Índices compostos para os padrões de acesso do DashboardService (agregações
// SUM/COUNT filtradas por tenant + status + janela de data) e da reconciliação
// de pagamento em finalizar(). `IF NOT EXISTS` torna a migration idempotente.
// Numa base de produção já grande, recriar estes índices com
// `CREATE INDEX CONCURRENTLY` fora da migration evita o lock de escrita.
export class DashboardHardeningIndexes1700000112000 implements MigrationInterface {
  name = 'DashboardHardeningIndexes1700000112000';

  async up(qr: QueryRunner): Promise<void> {
    // Receita/volume: corridas FINALIZADA por tenant, recortadas por finalizado_at.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_tenant_status_finalizado ON corridas (tenant_id, status, finalizado_at)`);
    // Séries "por dia/semana/mês" e "corridas hoje" varrem por created_at + status.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_tenant_status_created ON corridas (tenant_id, status, created_at)`);
    // Ranking/receita global (sem tenant): status + finalizado_at.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_status_finalizado ON corridas (status, finalizado_at)`);
    // "Categorias mais utilizadas": corridas FINALIZADA agrupadas por categoria_id.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_corridas_categoria_status ON corridas (categoria_id, status) WHERE categoria_id IS NOT NULL`);
    // payments: resumo/alertas por tenant + status + created_at.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_payments_tenant_status_created ON payments (tenant_id, status, created_at)`);
    // motoristas/passageiros: getStats por tenant + status.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_motoristas_tenant_status ON motoristas (tenant_id, status)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_passageiros_tenant_status ON passageiros (tenant_id, status)`);
    // "Motoristas online": tracking_locations por janela de recorded_at + tenant.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_tracking_recorded_tenant ON tracking_locations (recorded_at, tenant_id)`);
    // "Cidades operando" e séries de cidade: tenants ATIVO por cidade.
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_tenants_status_city ON tenants (status, city) WHERE deleted_at IS NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_tenant_status_finalizado`);
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_tenant_status_created`);
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_status_finalizado`);
    await qr.query(`DROP INDEX IF EXISTS idx_corridas_categoria_status`);
    await qr.query(`DROP INDEX IF EXISTS idx_payments_tenant_status_created`);
    await qr.query(`DROP INDEX IF EXISTS idx_motoristas_tenant_status`);
    await qr.query(`DROP INDEX IF EXISTS idx_passageiros_tenant_status`);
    await qr.query(`DROP INDEX IF EXISTS idx_tracking_recorded_tenant`);
    await qr.query(`DROP INDEX IF EXISTS idx_tenants_status_city`);
  }
}
