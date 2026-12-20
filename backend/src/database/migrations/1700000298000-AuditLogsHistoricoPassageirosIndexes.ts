import { MigrationInterface, QueryRunner } from 'typeorm';

// Histórico de Atividades dos passageiros (Painel → Passageiros) — mesmo
// desenho de 1700000297000 (motoristas): a tela pagina e filtra no banco,
// sempre dentro de uma janela de tempo, sobre o audit log da rede inteira.
// Índices PARCIAIS só nas linhas de passageiro:
//  - franquia: tenant_id + created_at DESC
//  - Matriz/rede: created_at DESC
//  - um passageiro / busca por nome: resource_id + created_at DESC
// O predicado precisa casar literalmente com RECURSOS_ATIVIDADE_PASSAGEIRO
// (backend/src/passageiros/atividades.catalogo.ts), na mesma ordem.
// IF NOT EXISTS, sem CONCURRENTLY: numa base de produção já grande, criar
// antes com CONCURRENTLY evita o lock de escrita, e esta migration vira no-op.
const PREDICADO = `resource IN ('passageiro', 'passageiros', 'passenger_payment_method')`;

export class AuditLogsHistoricoPassageirosIndexes1700000298000 implements MigrationInterface {
  name = 'AuditLogsHistoricoPassageirosIndexes1700000298000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_passageiro_tenant_data ON audit_logs (tenant_id, created_at DESC) WHERE ${PREDICADO}`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_passageiro_data ON audit_logs (created_at DESC) WHERE ${PREDICADO}`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_passageiro_recurso_data ON audit_logs (resource_id, created_at DESC) WHERE ${PREDICADO}`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_audit_logs_passageiro_recurso_data`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_audit_logs_passageiro_data`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_audit_logs_passageiro_tenant_data`);
  }
}
