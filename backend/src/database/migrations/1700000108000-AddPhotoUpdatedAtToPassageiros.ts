import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela "Editar Perfil" do app passageiro (espelha a do motorista, que já tem
// esta coluna) — data da última troca de foto, exibida como "Última
// atualização: ..." em vez de inventar uma data.
export class AddPhotoUpdatedAtToPassageiros1700000108000 implements MigrationInterface {
  name = 'AddPhotoUpdatedAtToPassageiros1700000108000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "photo_updated_at" TIMESTAMP NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "photo_updated_at";`);
  }
}
