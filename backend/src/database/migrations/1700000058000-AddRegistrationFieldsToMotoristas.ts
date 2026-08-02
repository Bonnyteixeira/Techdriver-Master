import { MigrationInterface, QueryRunner } from 'typeorm';

// Wizard de autocadastro do motorista (app mobile): até aqui `Motorista` era
// um registro puramente operacional, sem nenhum vínculo com `User`/login —
// quem cadastrava um motorista sempre era um admin via Painel Master. Estas
// colunas fecham esse gap: `user_id` liga o motorista à conta real criada no
// autocadastro (mesmo padrão de HrEmployee.userId), e billing_plan_id/
// contract_id/contract_accepted_at guardam a modalidade operacional e o
// aceite de contrato coletados no fim do wizard.
export class AddRegistrationFieldsToMotoristas1700000058000 implements MigrationInterface {
  name = 'AddRegistrationFieldsToMotoristas1700000058000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "user_id" uuid NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "billing_plan_id" uuid NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "contract_id" uuid NULL`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "contract_accepted_at" TIMESTAMP NULL`);

    await qr.query(`
      DO $$ BEGIN
        ALTER TABLE "motoristas" ADD CONSTRAINT "FK_motoristas_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await qr.query(`
      DO $$ BEGIN
        ALTER TABLE "motoristas" ADD CONSTRAINT "FK_motoristas_billing_plan_id" FOREIGN KEY ("billing_plan_id") REFERENCES "driver_billing_plans"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await qr.query(`
      DO $$ BEGIN
        ALTER TABLE "motoristas" ADD CONSTRAINT "FK_motoristas_contract_id" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" DROP CONSTRAINT IF EXISTS "FK_motoristas_contract_id"`);
    await qr.query(`ALTER TABLE "motoristas" DROP CONSTRAINT IF EXISTS "FK_motoristas_billing_plan_id"`);
    await qr.query(`ALTER TABLE "motoristas" DROP CONSTRAINT IF EXISTS "FK_motoristas_user_id"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "contract_accepted_at"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "contract_id"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "billing_plan_id"`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "user_id"`);
  }
}
