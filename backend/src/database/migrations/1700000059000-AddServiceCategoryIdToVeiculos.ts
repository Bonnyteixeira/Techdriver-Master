import { MigrationInterface, QueryRunner } from 'typeorm';

// Wizard de autocadastro do motorista: a "Categoria" do veículo (Etapa 03 do
// wizard) precisa vir do catálogo dinâmico por tenant (`service_categories`,
// ex.: GO/PLUS/BLACK — configurado pelo franqueado), não do enum fixo legado
// `VeiculoCategoria` (ECONOMICO/CONFORTO/PREMIUM/SUV/VAN/MOTO) que o resto do
// Painel Master já usa. Mantemos o enum legado intacto (nada o consome hoje é
// quebrado) e adicionamos esta FK nullable como a fonte real da categoria
// escolhida no cadastro.
export class AddServiceCategoryIdToVeiculos1700000059000 implements MigrationInterface {
  name = 'AddServiceCategoryIdToVeiculos1700000059000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "veiculos" ADD COLUMN IF NOT EXISTS "service_category_id" uuid NULL`);
    await qr.query(`
      DO $$ BEGIN
        ALTER TABLE "veiculos" ADD CONSTRAINT "FK_veiculos_service_category_id" FOREIGN KEY ("service_category_id") REFERENCES "service_categories"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "veiculos" DROP CONSTRAINT IF EXISTS "FK_veiculos_service_category_id"`);
    await qr.query(`ALTER TABLE "veiculos" DROP COLUMN IF EXISTS "service_category_id"`);
  }
}
