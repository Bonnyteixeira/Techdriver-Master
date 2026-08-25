import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela Forma de Pagamento — método usado por padrão em toda solicitação de
// corrida (ver Passageiro.metodoPagamentoPadrao). Reaproveita os mesmos 5
// valores de corridas.pagamento_metodo (nunca duplica a lista à mão).
export class AddMetodoPagamentoPadraoToPassageiro1700000101000 implements MigrationInterface {
  name = 'AddMetodoPagamentoPadraoToPassageiro1700000101000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DO $$ BEGIN
        CREATE TYPE "passageiros_metodo_pagamento_padrao_enum" AS ENUM ('PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CARTEIRA_DIGITAL', 'DINHEIRO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);
    await qr.query(`
      ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "metodo_pagamento_padrao" "passageiros_metodo_pagamento_padrao_enum" NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "metodo_pagamento_padrao";`);
    await qr.query(`DROP TYPE IF EXISTS "passageiros_metodo_pagamento_padrao_enum";`);
  }
}
