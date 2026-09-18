import { MigrationInterface, QueryRunner } from 'typeorm';

// Auditoria Enterprise Platinum (Plataforma & Integrações) — mesma classe de
// achado já corrigida em motoristas.contract_id/user_id e users.cargo_id:
// payment_routing_rules.gateway_prioridade_{1..4} têm FK pra
// tenant_payment_providers (ON DELETE SET NULL) sem nenhum índice de
// suporte. Excluir um gateway de pagamento força 4 varreduras completas de
// payment_routing_rules (uma por coluna de prioridade) pra aplicar o SET
// NULL — ação real e plausível (remover um gateway antigo/trocado).
export class AddPaymentRoutingRulesGatewayIndexes1700000171000 implements MigrationInterface {
  name = 'AddPaymentRoutingRulesGatewayIndexes1700000171000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_routing_rules_gateway_p1 ON payment_routing_rules (gateway_prioridade_1) WHERE gateway_prioridade_1 IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_routing_rules_gateway_p2 ON payment_routing_rules (gateway_prioridade_2) WHERE gateway_prioridade_2 IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_routing_rules_gateway_p3 ON payment_routing_rules (gateway_prioridade_3) WHERE gateway_prioridade_3 IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_routing_rules_gateway_p4 ON payment_routing_rules (gateway_prioridade_4) WHERE gateway_prioridade_4 IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_routing_rules_gateway_p1`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_routing_rules_gateway_p2`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_routing_rules_gateway_p3`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_routing_rules_gateway_p4`);
  }
}
