import { MigrationInterface, QueryRunner } from 'typeorm';

// "Editar Perfil" (app motorista) — BR-PROF-001/002: a Etapa 02 do wizard
// (RegisterDriverDto) já coleta `sexo`, mas DriverRegistrationService.register()
// nunca gravava esse campo no Motorista (achado real — coletado e descartado).
// Os demais campos novos (estado civil, nacionalidade, telefone secundário,
// número/complemento/bairro do endereço) nunca fizeram parte do wizard —
// Editar Perfil é o primeiro lugar que os coleta, não duplica nenhuma fonte
// existente (address/city/state/zip_code já existiam mas nunca eram
// preenchidos por lugar nenhum até agora).
export class AddMotoristaProfileFields1700000084000 implements MigrationInterface {
  name = 'AddMotoristaProfileFields1700000084000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas ADD COLUMN sexo VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN estado_civil VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN nacionalidade VARCHAR NULL DEFAULT 'Brasileira';
      ALTER TABLE motoristas ADD COLUMN phone_secondary VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN address_number VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN address_complement VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN neighborhood VARCHAR NULL;
      ALTER TABLE motoristas ADD COLUMN photo_updated_at TIMESTAMP NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE motoristas DROP COLUMN IF EXISTS sexo;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS estado_civil;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS nacionalidade;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS phone_secondary;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS address_number;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS address_complement;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS neighborhood;
      ALTER TABLE motoristas DROP COLUMN IF EXISTS photo_updated_at;
    `);
  }
}
