import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela Forma de Pagamento — nome impresso no cartão (não é dado sensível de
// PCI-DSS, só PAN/CVV/trilha magnética são), guardado só pra exibição.
export class AddHolderNameToPassengerCardTokens1700000102000 implements MigrationInterface {
  name = 'AddHolderNameToPassengerCardTokens1700000102000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passenger_card_tokens" ADD COLUMN IF NOT EXISTS "holder_name" VARCHAR NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passenger_card_tokens" DROP COLUMN IF EXISTS "holder_name";`);
  }
}
