import { MigrationInterface, QueryRunner } from 'typeorm';

// Espelha 1:1 a migration AddPhoneEmailChangeOtpToPassageiros1700000109000 —
// achado real de auditoria (varredura de integração app motorista x
// passageiro): o passageiro ganhou proteção por OTP pra trocar telefone/
// e-mail, o motorista ficou pra trás com o mesmo dado sensível editável
// direto. Mesmo mecanismo, mesmas colunas, mesmo motivo.
export class AddPhoneEmailChangeOtpToMotoristas1700000111000 implements MigrationInterface {
  name = 'AddPhoneEmailChangeOtpToMotoristas1700000111000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "pending_phone" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "phone_otp_hash" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "phone_otp_expires_at" TIMESTAMP NULL;`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "pending_email" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "email_otp_hash" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "motoristas" ADD COLUMN IF NOT EXISTS "email_otp_expires_at" TIMESTAMP NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "pending_phone";`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "phone_otp_hash";`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "phone_otp_expires_at";`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "pending_email";`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "email_otp_hash";`);
    await qr.query(`ALTER TABLE "motoristas" DROP COLUMN IF EXISTS "email_otp_expires_at";`);
  }
}
