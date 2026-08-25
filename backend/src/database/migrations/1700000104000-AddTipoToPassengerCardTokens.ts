import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela Forma de Pagamento — Crédito/Débito escolhido no cadastro (o gateway
// não distingue isso na tokenização em si, mas o app precisa saber pra
// exibir corretamente e pra "Método Padrão" apontar pro CARTAO_CREDITO/
// CARTAO_DEBITO certo). Default CREDITO pra linhas que já existirem.
export class AddTipoToPassengerCardTokens1700000104000 implements MigrationInterface {
  name = 'AddTipoToPassengerCardTokens1700000104000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "passenger_card_tokens_tipo_enum" AS ENUM ('CREDITO', 'DEBITO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await qr.query(`ALTER TABLE "passenger_card_tokens" ADD COLUMN IF NOT EXISTS "tipo" "passenger_card_tokens_tipo_enum" NOT NULL DEFAULT 'CREDITO';`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passenger_card_tokens" DROP COLUMN IF EXISTS "tipo";`);
    await qr.query(`DROP TYPE IF EXISTS "passenger_card_tokens_tipo_enum";`);
  }
}
