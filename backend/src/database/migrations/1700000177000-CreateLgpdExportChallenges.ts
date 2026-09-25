import { MigrationInterface, QueryRunner } from 'typeorm';

// Autoatendimento de portabilidade LGPD (art. 18, V) — desafio de 2º fator
// (senha + TOTP, ou senha + código por e-mail quando a conta não tem MFA)
// antes de liberar o export completo dos dados pessoais. Persistido no banco
// (e não em memória) pra funcionar igual em todas as réplicas do backend.
// O índice parcial acelera a cota diária (exports concluídos por usuário/24h),
// contada em lgpd_requests.
export class CreateLgpdExportChallenges1700000177000 implements MigrationInterface {
  name = 'CreateLgpdExportChallenges1700000177000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "lgpd_export_challenges" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "metodo" character varying(10) NOT NULL,
        "codigo_hash" character varying NULL,
        "tentativas" integer NOT NULL DEFAULT 0,
        "expira_em" TIMESTAMP NOT NULL,
        "usado_em" TIMESTAMP NULL,
        "ip" character varying NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_lgpd_export_challenges" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_lgpd_export_challenges_metodo" CHECK ("metodo" IN ('TOTP', 'EMAIL'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_lgpd_export_challenges_user" ON "lgpd_export_challenges" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_lgpd_requests_user_tipo_created" ON "lgpd_requests" ("user_id", "request_type", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_lgpd_requests_user_tipo_created"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "lgpd_export_challenges"`);
  }
}
