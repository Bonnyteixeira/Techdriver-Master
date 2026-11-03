import { MigrationInterface, QueryRunner } from 'typeorm';

// P0-20 / RN-060 — contador de erros do PIN/código de embarque na tentativa
// atual. Ao chegar no limite o servidor sorteia um PIN novo (CorridasService.
// iniciar) — sem isto o PIN de 4 dígitos podia ser adivinhado por força bruta.
export class EmbarquePinTentativas1700000260000 implements MigrationInterface {
  name = 'EmbarquePinTentativas1700000260000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" ADD COLUMN IF NOT EXISTS "pin_tentativas" integer NOT NULL DEFAULT 0`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "corridas" DROP COLUMN IF EXISTS "pin_tentativas"`);
  }
}
