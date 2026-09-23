import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 6 — F-04 (menor privilégio) + F-05 (trilha de auditoria imutável)
//
//  F-04: cria o papel `techdriver_app` (LOGIN, sem SUPERUSER) com apenas
//        CONNECT/USAGE/SELECT/INSERT/UPDATE/DELETE nas tabelas de dados e
//        USAGE nas sequences. A API passa a conectar com ele (APP_DB_USERNAME
//        no docker-compose); as migrations continuam com o papel privilegiado
//        atual (`techdriver`, o "migrator"). ALTER DEFAULT PRIVILEGES cobre
//        tabelas futuras.
//
//  F-05: `audit_logs` vira trilha forense — seq BIGSERIAL + hash-chain SHA-256
//        (pgcrypto), triggers que bloqueiam UPDATE/DELETE/TRUNCATE, REVOKE de
//        escrita destrutiva do papel de aplicação, e função de verificação da
//        cadeia. Linhas legadas são encadeadas por (created_at, id).
// ─────────────────────────────────────────────────────────────────────────────
export class Gate6LeastPrivilegeAndImmutableAudit1700000122000 implements MigrationInterface {
  name = 'Gate6LeastPrivilegeAndImmutableAudit1700000122000';

  async up(qr: QueryRunner): Promise<void> {
    // Fail-fast: sem APP_DB_PASSWORD esta migration caía num fallback fixo de
    // dev e fazia ALTER ROLE techdriver_app com ele. ALTER ROLE vale para o
    // CLUSTER inteiro — um `migration:run` feito de um shell sem a variável
    // (mesmo contra outro banco do mesmo servidor) rebaixava a senha do papel
    // da aplicação para um valor público do repositório. Incidente real em
    // 2026-09-23: o backend recriado não subia (PgBouncer: password
    // authentication failed) porque o papel estava com essa senha fraca.
    const appPwEnv = process.env.APP_DB_PASSWORD;
    if (!appPwEnv || !appPwEnv.trim()) {
      throw new Error(
        'Gate6LeastPrivilegeAndImmutableAudit: APP_DB_PASSWORD não está definida. ' +
          'Esta migration define a senha do papel techdriver_app (vale para o cluster inteiro) ' +
          'e não usa mais senha padrão. Defina APP_DB_PASSWORD (a mesma do .env do deploy) e rode de novo.',
      );
    }
    const appPw = appPwEnv.replace(/'/g, "''");

    await qr.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);

    // ── F-04 · papel de aplicação com menor privilégio ────────────────────
    await qr.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'techdriver_app') THEN
          CREATE ROLE techdriver_app LOGIN PASSWORD '${appPw}';
        ELSE
          ALTER ROLE techdriver_app LOGIN PASSWORD '${appPw}';
        END IF;
      END $$;
    `);
    await qr.query(`GRANT CONNECT ON DATABASE techdriver_db TO techdriver_app`);
    await qr.query(`GRANT USAGE ON SCHEMA public TO techdriver_app`);
    await qr.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO techdriver_app`);
    await qr.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO techdriver_app`);
    await qr.query(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO techdriver_app`);
    await qr.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO techdriver_app`);
    await qr.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO techdriver_app`);
    await qr.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO techdriver_app`);
    await qr.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`);
    await qr.query(`REVOKE CREATE ON SCHEMA public FROM techdriver_app`);

    // ── F-05 · audit_logs imutável + hash chain ──────────────────────────
    await qr.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS seq bigint`);
    await qr.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS row_hash char(64)`);
    await qr.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS prev_hash char(64)`);
    // seq monotônico na ORDEM CRONOLÓGICA real (created_at, id) — `ADD COLUMN
    // BIGSERIAL` numerava na ordem física da tabela, que não bate com a ordem
    // cronológica e quebrava a verificação da cadeia.
    await qr.query(`
      WITH ordenado AS (
        SELECT id, row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn FROM audit_logs
      )
      UPDATE audit_logs a SET seq = o.rn FROM ordenado o WHERE a.id = o.id
    `);
    await qr.query(`CREATE SEQUENCE IF NOT EXISTS audit_logs_seq_seq OWNED BY audit_logs.seq`);
    await qr.query(`SELECT setval('audit_logs_seq_seq', COALESCE((SELECT max(seq) FROM audit_logs), 0) + 1, false)`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN seq SET DEFAULT nextval('audit_logs_seq_seq')`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN seq SET NOT NULL`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_audit_logs_seq ON audit_logs (seq)`);

    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_row_payload(r audit_logs) RETURNS text
      LANGUAGE sql IMMUTABLE AS $BODY$
        SELECT coalesce(r.id::text,'') || '|' || coalesce(r.tenant_id::text,'') || '|' ||
               coalesce(r.user_id::text,'') || '|' || coalesce(r.action,'') || '|' ||
               coalesce(r.resource,'') || '|' || coalesce(r.resource_id::text,'') || '|' ||
               coalesce(r.ip,'') || '|' || coalesce(r.metadata::text,'') || '|' ||
               coalesce(to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US'),'')
      $BODY$;
    `);

    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_chain_insert() RETURNS trigger
      LANGUAGE plpgsql AS $BODY$
      DECLARE last_hash char(64);
      BEGIN
        PERFORM pg_advisory_xact_lock(hashtextextended('audit_logs_chain', 0));
        NEW.created_at := coalesce(NEW.created_at, now());
        SELECT row_hash INTO last_hash FROM audit_logs ORDER BY seq DESC LIMIT 1;
        NEW.prev_hash := coalesce(last_hash, repeat('0', 64));
        NEW.row_hash  := encode(digest(NEW.prev_hash || audit_logs_row_payload(NEW), 'sha256'), 'hex');
        RETURN NEW;
      END $BODY$;
    `);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_chain_insert ON audit_logs`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_chain_insert BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_chain_insert()`);

    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger
      LANGUAGE plpgsql AS $BODY$
      BEGIN
        RAISE EXCEPTION 'audit_logs e imutavel (trilha forense) — % negado', TG_OP USING ERRCODE = 'insufficient_privilege';
      END $BODY$;
    `);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs`);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs`);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_truncate ON audit_logs`);

    // backfill ANTES de criar os triggers de bloqueio — MESMA ordem (seq ASC)
    // que audit_logs_verify_chain() usa.
    await qr.query(`
      DO $BODY$
      DECLARE r audit_logs%ROWTYPE; last_hash char(64) := repeat('0', 64); h char(64);
      BEGIN
        FOR r IN SELECT * FROM audit_logs ORDER BY seq ASC LOOP
          h := encode(digest(last_hash || audit_logs_row_payload(r), 'sha256'), 'hex');
          UPDATE audit_logs SET prev_hash = last_hash, row_hash = h WHERE id = r.id;
          last_hash := h;
        END LOOP;
      END $BODY$;
    `);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN row_hash SET NOT NULL`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN prev_hash SET NOT NULL`);

    await qr.query(`CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable()`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable()`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_immutable()`);

    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_verify_chain()
      RETURNS TABLE(ok boolean, checked bigint, first_bad_seq bigint) LANGUAGE plpgsql AS $BODY$
      DECLARE r audit_logs%ROWTYPE; expected char(64); last_hash char(64) := repeat('0', 64); n bigint := 0;
      BEGIN
        FOR r IN SELECT * FROM audit_logs ORDER BY seq ASC LOOP
          n := n + 1;
          expected := encode(digest(last_hash || audit_logs_row_payload(r), 'sha256'), 'hex');
          IF r.prev_hash IS DISTINCT FROM last_hash OR r.row_hash IS DISTINCT FROM expected THEN
            RETURN QUERY SELECT false, n, r.seq; RETURN;
          END IF;
          last_hash := r.row_hash;
        END LOOP;
        RETURN QUERY SELECT true, n, NULL::bigint;
      END $BODY$;
    `);

    // F-05 · REVOKE de escrita destrutiva SÓ do papel de aplicação, SÓ em audit_logs
    await qr.query(`REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM techdriver_app`);
    await qr.query(`GRANT EXECUTE ON FUNCTION audit_logs_verify_chain() TO techdriver_app`);
  }

  async down(qr: QueryRunner): Promise<void> {
    for (const t of ['trg_audit_logs_chain_insert', 'trg_audit_logs_no_update', 'trg_audit_logs_no_delete', 'trg_audit_logs_no_truncate']) {
      await qr.query(`DROP TRIGGER IF EXISTS ${t} ON audit_logs`);
    }
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_chain_insert()`);
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_immutable()`);
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_verify_chain()`);
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_row_payload(audit_logs)`);
    await qr.query(`ALTER TABLE audit_logs DROP COLUMN IF EXISTS row_hash`);
    await qr.query(`ALTER TABLE audit_logs DROP COLUMN IF EXISTS prev_hash`);
    await qr.query(`ALTER TABLE audit_logs DROP COLUMN IF EXISTS seq`);
    await qr.query(`DROP SEQUENCE IF EXISTS audit_logs_seq_seq`);
    await qr.query(`
      DO $BODY$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='techdriver_app') THEN
          EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM techdriver_app';
          EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM techdriver_app';
          EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM techdriver_app';
          EXECUTE 'REASSIGN OWNED BY techdriver_app TO techdriver';
          EXECUTE 'DROP OWNED BY techdriver_app';
          EXECUTE 'DROP ROLE techdriver_app';
        END IF;
      END $BODY$;
    `);
  }
}
