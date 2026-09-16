import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Enterprise Gold Definitivo — Marketing & Promoções: o gatilho
// META_CORRIDAS existia no enum desde sempre mas nunca teve campo de meta
// configurável, então o motor de execução (marketing.service.ts) não tinha
// como avaliar a condição sem inventar um número que não vinha do cadastro
// real. Coluna nullable — automações já cadastradas com outros gatilhos não
// são afetadas; só META_CORRIDAS passa a exigir o valor (validado na camada
// de serviço, não aqui).
export class AddMetaCorridasToAutoPromotions1700000163000 implements MigrationInterface {
  name = 'AddMetaCorridasToAutoPromotions1700000163000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "marketing_auto_promotions" ADD COLUMN "meta_corridas" integer`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "marketing_auto_promotions" DROP COLUMN "meta_corridas"`);
  }
}
