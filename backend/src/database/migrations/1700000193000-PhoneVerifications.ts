import { MigrationInterface, QueryRunner } from 'typeorm';
import { aplicarPoliticas, PoliticaTabela, removerPoliticas } from '../rls/politicas-rls';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-038 — Verificação de telefone por OTP (SMS) obrigatória no cadastro, e
//  COMP-F0-02 — passageiro nascia ATIVO sem verificação nenhuma. Uma linha por
//  código enviado: só o HASH do código é guardado (sha256(id:código)), com
//  validade, limite de tentativas e consumo único pelo cadastro. Tabela por
//  tenant (o telefone é único por operação), com RLS desde o nascimento.
//  `users.phone_verified_at` registra quando o telefone da conta foi provado.
// ─────────────────────────────────────────────────────────────────────────────
const POLITICAS: PoliticaTabela[] = [{ tabela: 'phone_verifications' }];

export class PhoneVerifications1700000193000 implements MigrationInterface {
  name = 'PhoneVerifications1700000193000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "phone_verifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenant_id" uuid NOT NULL,
        "phone" varchar(20) NOT NULL,
        "purpose" varchar(30) NOT NULL,
        "code_hash" varchar(64) NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "max_attempts" integer NOT NULL DEFAULT 5,
        "expires_at" TIMESTAMP NOT NULL,
        "verified_at" TIMESTAMP NULL,
        "consumed_at" TIMESTAMP NULL,
        "ip" varchar(64) NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_phone_verifications" PRIMARY KEY ("id"),
        CONSTRAINT "FK_phone_verifications_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_phone_verifications_phone" CHECK ("phone" ~ '^\\+[0-9]{10,15}$'),
        CONSTRAINT "CHK_phone_verifications_purpose" CHECK ("purpose" IN ('CADASTRO_PASSAGEIRO', 'CADASTRO_MOTORISTA'))
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_phone_verifications_tenant_phone" ON "phone_verifications" ("tenant_id", "phone", "created_at" DESC)`);
    await aplicarPoliticas(qr, POLITICAS);
    await qr.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phone_verified_at" TIMESTAMP NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "phone_verified_at"`);
    await removerPoliticas(qr, POLITICAS);
    await qr.query(`DROP TABLE IF EXISTS "phone_verifications"`);
  }
}
