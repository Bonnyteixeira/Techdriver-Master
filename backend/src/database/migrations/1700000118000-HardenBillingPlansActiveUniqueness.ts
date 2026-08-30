import { MigrationInterface, QueryRunner } from 'typeorm';

// Certificação de produção (Financeiro — 2ª passada, achado real): a coluna
// `driver_billing_plans.active` tem `default: true` — criar um SEGUNDO ou
// TERCEIRO plano pra um tenant (via POST /billing-plans/tenant/:id, inclusive
// pelo próprio wizard de onboarding de franquia quando mais de um billingPlan
// é enviado sem `active:false` explícito nos demais) deixava mais de um plano
// "active" pro mesmo tenant sem nenhuma checagem. `findActivePlan()` (ordem
// createdAt ASC) sempre resolvia pro mais antigo, ignorando silenciosamente
// qualquer plano mais novo "ativado" por engano — um operador trocando a
// comissão continuava sendo cobrado pela regra antiga sem perceber.
// BillingPlansService.createPlan() agora desativa os demais atomicamente na
// criação (fix em código); esta migration garante a MESMA regra no banco,
// como última linha de defesa — nunca depender só do TypeScript pra uma
// invariante financeira crítica.
export class HardenBillingPlansActiveUniqueness1700000118000 implements MigrationInterface {
  name = 'HardenBillingPlansActiveUniqueness1700000118000';

  async up(qr: QueryRunner): Promise<void> {
    // Auto-cura: se já existir mais de um plano ativo pro mesmo tenant
    // (estado que o bug de código permitia), mantém ativo só o mais antigo
    // (mesmo critério de desempate que findActivePlan() já usa em runtime) e
    // desativa os demais — nunca aborta a migration por dado já inconsistente.
    await qr.query(`
      WITH ranked AS (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY created_at ASC) AS rn
        FROM driver_billing_plans
        WHERE active = true
      )
      UPDATE driver_billing_plans
      SET active = false
      WHERE id IN (SELECT id FROM ranked WHERE rn > 1)
    `);

    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_driver_billing_plans_tenant_active
        ON driver_billing_plans (tenant_id)
        WHERE active = true
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_driver_billing_plans_tenant_active`);
  }
}
