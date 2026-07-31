import { MigrationInterface, QueryRunner } from 'typeorm';

// P7 (hardening — certificação nacional): achado real por teste de
// concorrência HTTP contra Postgres real — duas requisições POST /payments
// simultâneas para a mesma corrida criavam dois registros Payment distintos
// (cada um com seu próprio id/referenceId), duplicando o crédito de
// settlement na carteira do motorista e da franquia. A checagem em código
// (`findOne({rideId})` antes do `save()`) tem uma janela de corrida — só uma
// constraint real no banco fecha isso.
export class AddPaymentsRideIdUniqueConstraint1700000055000 implements MigrationInterface {
  name = 'AddPaymentsRideIdUniqueConstraint1700000055000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "payments" ADD CONSTRAINT "uq_payments_ride_id" UNIQUE ("ride_id")`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "uq_payments_ride_id"`);
  }
}
