import { MigrationInterface, QueryRunner } from 'typeorm';

// Etapa de Endereço (nova etapa do wizard de autocadastro do passageiro, app
// mobile) — CEP passou a autopreencher também o país via ViaCEP (sempre
// 'Brasil' na prática), então `passageiros` precisa da coluna pra persistir
// o valor, mesmo raciocínio de AddPassengerOnboardingStructures1700000086000
// para os demais campos de endereço.
export class AddPassengerAddressCountry1700000093000 implements MigrationInterface {
  name = 'AddPassengerAddressCountry1700000093000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE passageiros ADD COLUMN country VARCHAR;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE passageiros DROP COLUMN IF EXISTS country;
    `);
  }
}
