import { MigrationInterface, QueryRunner } from 'typeorm';

// "Meu Perfil" (app passageiro) — BR-PERFIL-004/005: troca de telefone e
// e-mail exige confirmação por código antes de gravar o valor definitivo.
// Sem infraestrutura de SMS na plataforma, o código é enviado por e-mail
// (EmailService/Resend, já usado no reset de senha) — pro telefone, ao
// e-mail JÁ cadastrado (prova posse da conta); pro e-mail, ao e-mail NOVO
// (prova posse do e-mail que está sendo reivindicado). Os campos "pending_*"
// guardam o valor proposto até a confirmação; nada é gravado na coluna
// definitiva (phone/email) antes do código bater.
export class AddPhoneEmailChangeOtpToPassageiros1700000109000 implements MigrationInterface {
  name = 'AddPhoneEmailChangeOtpToPassageiros1700000109000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "pending_phone" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "phone_otp_hash" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "phone_otp_expires_at" TIMESTAMP NULL;`);
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "pending_email" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "email_otp_hash" VARCHAR NULL;`);
    await qr.query(`ALTER TABLE "passageiros" ADD COLUMN IF NOT EXISTS "email_otp_expires_at" TIMESTAMP NULL;`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "pending_phone";`);
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "phone_otp_hash";`);
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "phone_otp_expires_at";`);
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "pending_email";`);
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "email_otp_hash";`);
    await qr.query(`ALTER TABLE "passageiros" DROP COLUMN IF EXISTS "email_otp_expires_at";`);
  }
}
