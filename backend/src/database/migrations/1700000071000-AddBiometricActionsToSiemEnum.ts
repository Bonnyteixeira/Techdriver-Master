import { MigrationInterface, QueryRunner } from 'typeorm';

// Mesma limitação já documentada em 1700000046000-FixWalletTransactionsTypeEnumDrift:
// o enum do Postgres não é alterado por synchronize (sempre false neste projeto),
// então valores novos de SiemAction precisam de ALTER TYPE explícito aqui.
export class AddBiometricActionsToSiemEnum1700000071000 implements MigrationInterface {
  name = 'AddBiometricActionsToSiemEnum1700000071000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE siem_events_action_enum ADD VALUE IF NOT EXISTS 'BIOMETRIC_ENABLED';`);
    await qr.query(`ALTER TYPE siem_events_action_enum ADD VALUE IF NOT EXISTS 'BIOMETRIC_DISABLED';`);
    await qr.query(`ALTER TYPE siem_events_action_enum ADD VALUE IF NOT EXISTS 'BIOMETRIC_LOGIN_SUCCESS';`);
    await qr.query(`ALTER TYPE siem_events_action_enum ADD VALUE IF NOT EXISTS 'BIOMETRIC_LOGIN_FAILED';`);
    await qr.query(`ALTER TYPE siem_events_action_enum ADD VALUE IF NOT EXISTS 'BIOMETRIC_DEVICE_MISMATCH';`);
  }

  async down(_qr: QueryRunner): Promise<void> {
    // Postgres não suporta DROP VALUE — sem down real (mesma limitação de 1700000046000).
  }
}
