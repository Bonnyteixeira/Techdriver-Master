import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-075 / D8 — mesma conta com os dois papéis do app (passageiro e
//  motorista). `users.role` continua sendo o papel ATIVO (contexto da sessão):
//  JwtStrategy (payload.role === user.role), RolesGuard e o contexto de RLS
//  seguem funcionando sem mudança. `perfis_app` lista os papéis de app que a
//  conta POSSUI (subconjunto de DRIVER/PASSENGER); a troca de perfil só
//  aceita um papel dessa lista e reemite os tokens (os antigos caem sozinhos
//  pela checagem de papel da JwtStrategy). Backfill: contas de app atuais
//  passam a ter o próprio papel na lista.
// ─────────────────────────────────────────────────────────────────────────────
export class UserPerfisApp1700000195000 implements MigrationInterface {
  name = 'UserPerfisApp1700000195000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "perfis_app" varchar(20)[] NOT NULL DEFAULT '{}'`);
    await qr.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_perfis_app"`);
    await qr.query(`ALTER TABLE "users" ADD CONSTRAINT "CHK_users_perfis_app" CHECK ("perfis_app" <@ ARRAY['DRIVER', 'PASSENGER']::varchar(20)[])`);
    await qr.query(`UPDATE "users" SET "perfis_app" = ARRAY["role"::text]::varchar(20)[] WHERE "role" IN ('DRIVER', 'PASSENGER') AND cardinality("perfis_app") = 0`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "CHK_users_perfis_app"`);
    await qr.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "perfis_app"`);
  }
}
