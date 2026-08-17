import { MigrationInterface, QueryRunner } from 'typeorm';

// Login biométrico (Face ID/Touch ID/Digital) no app mobile — ver User entity.
// Camada opcional sobre a sessão JWT já existente; nenhum dado biométrico em
// si é armazenado (isso fica exclusivamente no enclave seguro do aparelho),
// só o estado de opt-in e o último dispositivo/horário de uso.
export class AddBiometricFieldsToUsers1700000070000 implements MigrationInterface {
  name = 'AddBiometricFieldsToUsers1700000070000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS biometric_enabled BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_biometric_login_at TIMESTAMP NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_device_id VARCHAR NULL;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users DROP COLUMN IF EXISTS biometric_enabled;
      ALTER TABLE users DROP COLUMN IF EXISTS last_biometric_login_at;
      ALTER TABLE users DROP COLUMN IF EXISTS last_device_id;
    `);
  }
}
