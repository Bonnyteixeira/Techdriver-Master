import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Plataforma & Integrações) — mesma classe de
// achado já corrigida em payment_routing_rules.gateway_prioridade_{1..4}
// (1700000171000), agora na tabela de maior volume real do sistema:
// payments.tenant_payment_provider_id tem FK pra tenant_payment_providers
// (ON DELETE SET NULL) sem nenhum índice de suporte. Excluir um gateway de
// pagamento antigo/trocado força uma varredura completa de `payments` —
// a tabela que cresce a cada corrida/assinatura/royalty cobrados — só pra
// aplicar o SET NULL nas linhas que referenciam aquele gateway.
export class AddPaymentsTenantProviderIndex1700000172000 implements MigrationInterface {
  name = 'AddPaymentsTenantProviderIndex1700000172000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_payments_tenant_payment_provider_id ON payments (tenant_payment_provider_id) WHERE tenant_payment_provider_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_payments_tenant_payment_provider_id`);
  }
}
