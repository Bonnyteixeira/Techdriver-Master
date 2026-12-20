import { MigrationInterface, QueryRunner } from 'typeorm';

// Histórico de Atividades dos motoristas (Painel → Motoristas) — a tela agora
// pagina e filtra no banco, sempre dentro de uma janela de tempo, sobre o
// audit log da rede inteira (cresce sem parar: várias cidades × milhares de
// motoristas × todo evento auditado). Índices PARCIAIS só nas linhas de
// motorista — ficam pequenos mesmo com o audit log grande:
//  - franquia: tenant_id + created_at DESC (feed da própria cidade)
//  - Matriz/rede: created_at DESC
//  - um motorista / busca por nome: resource_id + created_at DESC
// O predicado precisa casar literalmente com o usado em
// MotoristasService.listActivities (RECURSOS_ATIVIDADE_MOTORISTA).
// Mesmo padrão de AddDriverBonusQueryIndex (IF NOT EXISTS, sem CONCURRENTLY:
// numa base de produção já grande, criar antes com CONCURRENTLY evita o lock
// de escrita, e esta migration vira no-op).
const PREDICADO = `resource IN ('motorista', 'motoristas', 'motorista_categorias')`;

export class AuditLogsHistoricoMotoristasIndexes1700000297000 implements MigrationInterface {
  name = 'AuditLogsHistoricoMotoristasIndexes1700000297000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_motorista_tenant_data ON audit_logs (tenant_id, created_at DESC) WHERE ${PREDICADO}`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_motorista_data ON audit_logs (created_at DESC) WHERE ${PREDICADO}`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_motorista_recurso_data ON audit_logs (resource_id, created_at DESC) WHERE ${PREDICADO}`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_audit_logs_motorista_recurso_data`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_audit_logs_motorista_data`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_audit_logs_motorista_tenant_data`);
  }
}
