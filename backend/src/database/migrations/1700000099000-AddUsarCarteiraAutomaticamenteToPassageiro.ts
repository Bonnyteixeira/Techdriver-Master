import { MigrationInterface, QueryRunner } from 'typeorm';

// Carteira do Passageiro — preferência "usar saldo da carteira
// automaticamente" (só a flag; o motor de pagamento da corrida continua
// usando 1 método só, sem split entre carteira e cartão — decisão explícita
// do usuário ao aprovar o plano, mesmo espírito do item "conversão de
// créditos" do mesmo pedido: preparar, não implementar o motor agora).
export class AddUsarCarteiraAutomaticamenteToPassageiro1700000099000 implements MigrationInterface {
  name = 'AddUsarCarteiraAutomaticamenteToPassageiro1700000099000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE passageiros ADD COLUMN usar_carteira_automaticamente BOOLEAN NOT NULL DEFAULT false;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE passageiros DROP COLUMN IF EXISTS usar_carteira_automaticamente;
    `);
  }
}
