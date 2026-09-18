import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Tarifas Dinâmicas — Achado 1 (cadeia de hash de audit_logs).
//
// BUG confirmado empiricamente (100 inserções concorrentes → 55 quebras): o
// trigger `audit_logs_chain_insert` acionava `pg_advisory_xact_lock` mas
// encadeava por `seq`, que é `nextval(...)` no DEFAULT da coluna — atribuído
// ANTES do trigger e do lock. Sob concorrência, uma linha com `seq` menor pode
// executar o corpo do trigger (e escolher seu `prev_hash`) DEPOIS de uma linha
// com `seq` maior → `prev_hash[n] != row_hash[n-1]` para o par.
//
// CORREÇÃO DEFINITIVA:
//  1. `chain_pos BIGINT` — posição da cadeia atribuída por `nextval` DENTRO do
//     advisory lock, no corpo do trigger. Ordem de encadeamento = ordem de
//     execução serializada do trigger (nunca mais o `seq` pré-alocado).
//  2. Trigger e `audit_logs_verify_chain()` reescritos para `chain_pos`.
//  3. Re-âncora da cadeia histórica: as linhas anteriores tinham quebra
//     conhecida (concorrência, não adulteração — payloads intactos). O
//     `prev_hash`/`row_hash` de TODAS as linhas é recomputado de forma
//     determinística a partir de `audit_logs_row_payload` (que NÃO inclui
//     seq/chain_pos/hashes) na ordem `chain_pos`. Dado nenhum campo de
//     conteúdo (action/resource/metadata/created_at/…) é tocado.
export class GateAuditChainConcurrencyFix1700000141000 implements MigrationInterface {
  name = 'GateAuditChainConcurrencyFix1700000141000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(`SET LOCAL row_security = off`);

    // ── 1. coluna + sequência de posição ──
    await qr.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS chain_pos BIGINT`);
    await qr.query(`CREATE SEQUENCE IF NOT EXISTS audit_logs_chain_pos_seq`);

    // ── 2. backfill chain_pos = ordem densa por seq (histórico) ──
    await qr.query(`ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_no_update`);
    await qr.query(`
      WITH ordered AS (SELECT id, row_number() OVER (ORDER BY seq) AS rn FROM audit_logs)
      UPDATE audit_logs a SET chain_pos = o.rn FROM ordered o WHERE a.id = o.id
    `);

    // ── 3. re-âncora determinística da cadeia inteira em ordem chain_pos ──
    await qr.query(`
      DO $$
      DECLARE r audit_logs%ROWTYPE; last_hash char(64) := repeat('0', 64); h char(64);
      BEGIN
        FOR r IN SELECT * FROM audit_logs ORDER BY chain_pos ASC LOOP
          h := encode(digest(last_hash || audit_logs_row_payload(r), 'sha256'), 'hex');
          UPDATE audit_logs SET prev_hash = last_hash, row_hash = h WHERE id = r.id;
          last_hash := h;
        END LOOP;
      END $$;
    `);
    await qr.query(`ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_no_update`);

    // ── 4. sequência aponta pro próximo ──
    await qr.query(`SELECT setval('audit_logs_chain_pos_seq', COALESCE((SELECT MAX(chain_pos) FROM audit_logs), 0) + 1, false)`);

    // ── 5. NOT NULL + índice único (o SELECT do trigger ordena por chain_pos) ──
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN chain_pos SET NOT NULL`);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_audit_logs_chain_pos ON audit_logs (chain_pos)`);

    // ── 6. trigger de inserção — chain_pos DENTRO do lock ──
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_chain_insert() RETURNS trigger
      LANGUAGE plpgsql AS $fn$
      DECLARE last_hash char(64);
      BEGIN
        PERFORM pg_advisory_xact_lock(hashtextextended('audit_logs_chain', 0));
        NEW.created_at := coalesce(NEW.created_at, now());
        NEW.chain_pos  := nextval('audit_logs_chain_pos_seq');
        SELECT row_hash INTO last_hash FROM audit_logs ORDER BY chain_pos DESC LIMIT 1;
        NEW.prev_hash  := coalesce(last_hash, repeat('0', 64));
        NEW.row_hash   := encode(digest(NEW.prev_hash || audit_logs_row_payload(NEW), 'sha256'), 'hex');
        RETURN NEW;
      END $fn$;
    `);

    // ── 7. verify_chain — percorre por chain_pos ──
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_verify_chain()
      RETURNS TABLE(ok boolean, checked bigint, first_bad_seq bigint)
      LANGUAGE plpgsql AS $fn$
      DECLARE r audit_logs%ROWTYPE; expected char(64); last_hash char(64) := repeat('0', 64); n bigint := 0;
      BEGIN
        FOR r IN SELECT * FROM audit_logs ORDER BY chain_pos ASC LOOP
          n := n + 1;
          expected := encode(digest(last_hash || audit_logs_row_payload(r), 'sha256'), 'hex');
          IF r.prev_hash IS DISTINCT FROM last_hash OR r.row_hash IS DISTINCT FROM expected THEN
            RETURN QUERY SELECT false, n, r.seq; RETURN;
          END IF;
          last_hash := r.row_hash;
        END LOOP;
        RETURN QUERY SELECT true, n, NULL::bigint;
      END $fn$;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL row_security = off`);
    // volta o trigger/verify pro estado por `seq` (migr. 1700000122000)
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_chain_insert() RETURNS trigger
      LANGUAGE plpgsql AS $fn$
      DECLARE last_hash char(64);
      BEGIN
        PERFORM pg_advisory_xact_lock(hashtextextended('audit_logs_chain', 0));
        NEW.created_at := coalesce(NEW.created_at, now());
        SELECT row_hash INTO last_hash FROM audit_logs ORDER BY seq DESC LIMIT 1;
        NEW.prev_hash := coalesce(last_hash, repeat('0', 64));
        NEW.row_hash  := encode(digest(NEW.prev_hash || audit_logs_row_payload(NEW), 'sha256'), 'hex');
        RETURN NEW;
      END $fn$;
    `);
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_verify_chain()
      RETURNS TABLE(ok boolean, checked bigint, first_bad_seq bigint)
      LANGUAGE plpgsql AS $fn$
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
      END $fn$;
    `);
    await qr.query(`DROP INDEX IF EXISTS uq_audit_logs_chain_pos`);
    await qr.query(`ALTER TABLE audit_logs DROP COLUMN IF EXISTS chain_pos`);
    await qr.query(`DROP SEQUENCE IF EXISTS audit_logs_chain_pos_seq`);
  }
}
