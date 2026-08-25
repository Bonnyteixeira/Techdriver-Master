import { MigrationInterface, QueryRunner } from 'typeorm';

// Etapa de Endereço (nova etapa do wizard de autocadastro do motorista, app
// mobile) — CEP passou a autopreencher também o país via ViaCEP (sempre
// 'Brasil' na prática), então `motoristas` precisa da coluna pra persistir o
// valor. Mesmo raciocínio de AddPassengerAddressCountry1700000093000; as
// demais colunas de endereço (address/address_number/address_complement/
// neighborhood/city/state/zip_code) já existiam desde AddMotoristaProfileFields
// (1700000084000) — só nunca eram preenchidas no cadastro em si (só em
// Editar Perfil).
export class AddDriverAddressCountry1700000094000 implements MigrationInterface {
  name = 'AddDriverAddressCountry1700000094000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas ADD COLUMN country VARCHAR;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas DROP COLUMN IF EXISTS country;
    `);
  }
}
