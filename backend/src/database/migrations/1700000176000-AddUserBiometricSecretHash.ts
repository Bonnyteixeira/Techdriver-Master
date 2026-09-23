import { MigrationInterface, QueryRunner } from 'typeorm';

// Login biométrico na tela de Login (app mobile) — até aqui a biometria só
// destravava uma sessão JWT ainda viva; depois de "Sair" (refresh token
// revogado) não havia credencial nenhuma pra ela destravar, então o Login
// nunca podia oferecer a digital/rosto. Guarda só o SHA-256 do segredo de
// aparelho emitido em PATCH /auth/biometric/enable (o segredo cru vive no
// SecureStore do aparelho, protegido pela biometria). Aditiva e nullable:
// contas que já tinham biometria ativa continuam funcionando no gate de
// sessão e ganham o segredo na próxima ativação/destravamento.
export class AddUserBiometricSecretHash1700000176000 implements MigrationInterface {
  name = 'AddUserBiometricSecretHash1700000176000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "biometric_secret_hash" character varying NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "biometric_secret_hash"`);
  }
}
