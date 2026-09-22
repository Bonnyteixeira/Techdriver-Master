import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise (Fase 3 — Banco de Dados) — varredura real contra
// pg_constraint/pg_index encontrou 15 foreign keys sem nenhum índice
// cobrindo a coluna: tenants.referred_by_tenant_id,
// motoristas.{billing_plan_id,referred_by_driver_id},
// driver_documents.{motorista_id,tipo_documento_id},
// veiculos.{motorista_id,service_category_id}, cupons_vinculados.cupom_id,
// corridas_agendadas.{corrida_id,motorista_id,passageiro_id},
// withdrawal_requests.wallet_id, corrida_mensagens.motorista_id,
// help_faq_items.categoria_id, help_article_feedback.motorista_id.
// Sem índice, todo JOIN/filtro por essas colunas (ex.: "documentos deste
// motorista", "saques pendentes desta carteira") força seq scan — o maior
// ganho de performance disponível conforme a tabela cresce. `CREATE INDEX
// IF NOT EXISTS` simples (mesmo padrão de DashboardHardeningIndexes/
// AddDriverBonusQueryIndex) — não CONCURRENTLY, que não roda dentro da
// transação da migration; numa base de produção já grande, recriar com
// CONCURRENTLY fora da migration evita o lock de escrita.
export class AddMissingForeignKeyIndexes1700000175000 implements MigrationInterface {
  name = 'AddMissingForeignKeyIndexes1700000175000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const indexes: Array<[string, string, string]> = [
      ['idx_tenants_referred_by_tenant_id', 'tenants', 'referred_by_tenant_id'],
      ['idx_motoristas_billing_plan_id', 'motoristas', 'billing_plan_id'],
      ['idx_motoristas_referred_by_driver_id', 'motoristas', 'referred_by_driver_id'],
      ['idx_driver_documents_motorista_id', 'driver_documents', 'motorista_id'],
      ['idx_driver_documents_tipo_documento_id', 'driver_documents', 'tipo_documento_id'],
      ['idx_veiculos_motorista_id', 'veiculos', 'motorista_id'],
      ['idx_veiculos_service_category_id', 'veiculos', 'service_category_id'],
      ['idx_cupons_vinculados_cupom_id', 'cupons_vinculados', 'cupom_id'],
      ['idx_corridas_agendadas_corrida_id', 'corridas_agendadas', 'corrida_id'],
      ['idx_corridas_agendadas_motorista_id', 'corridas_agendadas', 'motorista_id'],
      ['idx_corridas_agendadas_passageiro_id', 'corridas_agendadas', 'passageiro_id'],
      ['idx_withdrawal_requests_wallet_id', 'withdrawal_requests', 'wallet_id'],
      ['idx_corrida_mensagens_motorista_id', 'corrida_mensagens', 'motorista_id'],
      ['idx_help_faq_items_categoria_id', 'help_faq_items', 'categoria_id'],
      ['idx_help_article_feedback_motorista_id', 'help_article_feedback', 'motorista_id'],
    ];

    for (const [indexName, table, column] of indexes) {
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS ${indexName} ON ${table} (${column})`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const indexNames = [
      'idx_tenants_referred_by_tenant_id',
      'idx_motoristas_billing_plan_id',
      'idx_motoristas_referred_by_driver_id',
      'idx_driver_documents_motorista_id',
      'idx_driver_documents_tipo_documento_id',
      'idx_veiculos_motorista_id',
      'idx_veiculos_service_category_id',
      'idx_cupons_vinculados_cupom_id',
      'idx_corridas_agendadas_corrida_id',
      'idx_corridas_agendadas_motorista_id',
      'idx_corridas_agendadas_passageiro_id',
      'idx_withdrawal_requests_wallet_id',
      'idx_corrida_mensagens_motorista_id',
      'idx_help_faq_items_categoria_id',
      'idx_help_article_feedback_motorista_id',
    ];
    for (const indexName of indexNames) {
      await queryRunner.query(`DROP INDEX IF EXISTS ${indexName}`);
    }
  }
}
