import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Tarifas Dinâmicas — Achado 3 + 10 (performance de escrita sob concorrência
// / escala nacional).
//
// PROBLEMA MEDIDO (histograma Prometheus, bancada ociosa, 5 000 tenants):
//   PATCH /:id  conc 10 → P95 833 ms · conc 20 → 2147 ms · conc 50 → 3333 ms.
// As queries do módulo custam 2–8 ms — TODA a latência é fila no
// `pg_advisory_xact_lock` que o trigger `audit_logs_chain_insert` segurava até
// o COMMIT. Como agora TODA mutação grava a linha de auditoria na mesma
// transação (Achado 2), TODA escrita da plataforma passou a serializar nesse
// lock global. Achado 2 (rastro transacional) e Achado 3 ("jamais lock global")
// entraram em conflito direto.
//
// CORREÇÃO DEFINITIVA — selagem assíncrona (padrão de trilha append-only em
// escala: grava rápido, sela o encadeamento logo depois, verificável):
//
//  1. INSERT: o trigger só carimba `created_at`. `chain_pos`/`prev_hash`/
//     `row_hash` nascem NULL. SEM advisory lock, SEM hash no caminho de escrita.
//     A linha continua na MESMA transação da mutação (Achado 2 intacto: nenhuma
//     mutação sem rastro; se a mutação reverte, o rastro some junto).
//
//  2. SELAGEM: `audit_logs_seal_pending(batch)` — escritor ÚNICO, coordenado por
//     `pg_try_advisory_xact_lock('audit_logs_sealer')` (lock que SÓ os seladores
//     disputam entre si; nenhum escritor de negócio jamais o toca). Atribui
//     `chain_pos := nextval(...)` em ordem de `seq`, encadeia `prev_hash`/
//     `row_hash` a partir da última linha selada. O `AuditLogsSealerService`
//     roda isso a cada 1 s e é "cutucado" logo após cada escrita → cauda selada
//     em milissegundos na prática.
//
//  3. IMUTABILIDADE: `audit_logs_guard()` substitui `audit_logs_immutable()`.
//     UPDATE só passa quando é uma selagem legítima (`OLD.chain_pos IS NULL` →
//     preenche as 3 colunas de cadeia, nada mais muda). Toda outra UPDATE,
//     todo DELETE, todo TRUNCATE → exceção. Uma linha sela UMA vez; linha
//     selada é imutável como antes.
//
//  4. `audit_logs_verify_chain()` / `_tail()` percorrem só linhas SELADAS
//     (`chain_pos IS NOT NULL`). `audit_logs_unsealed_count()` expõe o atraso
//     de selagem (gauge Prometheus; alerta se crescer).
export class GateAuditChainAsyncSealer1700000145000 implements MigrationInterface {
  name = 'GateAuditChainAsyncSealer1700000145000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(`SET LOCAL row_security = off`);

    // ── 1. colunas de cadeia agora são preenchidas na selagem → nullable ──
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN chain_pos DROP NOT NULL`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN prev_hash DROP NOT NULL`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN row_hash  DROP NOT NULL`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_unsealed ON audit_logs (seq) WHERE chain_pos IS NULL`);

    // ── 2. trigger de INSERT: só created_at, sem lock, sem hash ──
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_chain_insert() RETURNS trigger
      LANGUAGE plpgsql AS $fn$
      BEGIN
        NEW.created_at := coalesce(NEW.created_at, now());
        NEW.chain_pos  := NULL;
        NEW.prev_hash  := NULL;
        NEW.row_hash   := NULL;
        RETURN NEW;
      END $fn$;
    `);

    // ── 3. selador: escritor único via try-lock dedicado ──
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_seal_pending(p_batch integer DEFAULT 1000)
      RETURNS integer
      LANGUAGE plpgsql AS $fn$
      DECLARE
        r audit_logs%ROWTYPE;
        last_hash char(64);
        h char(64);
        pos bigint;
        n integer := 0;
      BEGIN
        -- lock que SÓ seladores disputam; escritores de negócio nunca o tocam
        IF NOT pg_try_advisory_xact_lock(hashtextextended('audit_logs_sealer', 0)) THEN
          RETURN 0; -- outro selador já está no comando; sai sem bloquear
        END IF;

        SELECT row_hash, chain_pos INTO last_hash, pos
        FROM audit_logs WHERE chain_pos IS NOT NULL
        ORDER BY chain_pos DESC LIMIT 1;
        last_hash := coalesce(last_hash, repeat('0', 64));
        pos := coalesce(pos, 0);

        FOR r IN
          SELECT * FROM audit_logs WHERE chain_pos IS NULL ORDER BY seq ASC LIMIT p_batch
        LOOP
          pos := pos + 1;
          h := encode(digest(last_hash || audit_logs_row_payload(r), 'sha256'), 'hex');
          UPDATE audit_logs
             SET chain_pos = pos, prev_hash = last_hash, row_hash = h
           WHERE id = r.id;
          last_hash := h;
          n := n + 1;
        END LOOP;

        -- mantém a sequência de posição coerente para quem inspecionar
        IF n > 0 THEN
          PERFORM setval('audit_logs_chain_pos_seq', pos, true);
        END IF;
        RETURN n;
      END $fn$;
    `);

    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_unsealed_count()
      RETURNS bigint LANGUAGE sql AS $fn$
        SELECT count(*)::bigint FROM audit_logs WHERE chain_pos IS NULL
      $fn$;
    `);

    // ── 4. guarda de imutabilidade: só selagem legítima passa ──
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_guard() RETURNS trigger
      LANGUAGE plpgsql AS $fn$
      BEGIN
        IF TG_OP = 'UPDATE' THEN
          IF OLD.chain_pos IS NULL
             AND NEW.chain_pos IS NOT NULL
             AND NEW.id           IS NOT DISTINCT FROM OLD.id
             AND NEW.seq          IS NOT DISTINCT FROM OLD.seq
             AND NEW.tenant_id    IS NOT DISTINCT FROM OLD.tenant_id
             AND NEW.user_id      IS NOT DISTINCT FROM OLD.user_id
             AND NEW.action       IS NOT DISTINCT FROM OLD.action
             AND NEW.resource     IS NOT DISTINCT FROM OLD.resource
             AND NEW.resource_id  IS NOT DISTINCT FROM OLD.resource_id
             AND NEW.ip           IS NOT DISTINCT FROM OLD.ip
             AND NEW.metadata     IS NOT DISTINCT FROM OLD.metadata
             AND NEW.created_at   IS NOT DISTINCT FROM OLD.created_at
          THEN
            RETURN NEW; -- selagem: preenche chain_pos/prev_hash/row_hash, nada mais
          END IF;
          RAISE EXCEPTION 'audit_logs e imutavel (trilha forense) — UPDATE negado'
            USING ERRCODE = 'insufficient_privilege';
        END IF;
        RAISE EXCEPTION 'audit_logs e imutavel (trilha forense) — % negado', TG_OP
          USING ERRCODE = 'insufficient_privilege';
      END $fn$;
    `);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs`);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_guard()`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_guard()`);

    // ── 5. verificação percorre só o que está selado ──
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_verify_chain()
      RETURNS TABLE(ok boolean, checked bigint, first_bad_seq bigint)
      LANGUAGE plpgsql AS $fn$
      DECLARE r audit_logs%ROWTYPE; expected char(64); last_hash char(64) := repeat('0', 64); n bigint := 0;
      BEGIN
        FOR r IN SELECT * FROM audit_logs WHERE chain_pos IS NOT NULL ORDER BY chain_pos ASC LOOP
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
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_verify_chain_tail(n integer)
      RETURNS TABLE(ok boolean, checked bigint, first_bad_pos bigint)
      LANGUAGE plpgsql AS $fn$
      DECLARE
        r audit_logs%ROWTYPE; expected char(64); last_hash char(64);
        piso bigint; maxpos bigint; cnt bigint := 0;
      BEGIN
        SELECT COALESCE(MAX(chain_pos), 0) INTO maxpos FROM audit_logs WHERE chain_pos IS NOT NULL;
        IF maxpos = 0 THEN RETURN QUERY SELECT true, 0::bigint, NULL::bigint; RETURN; END IF;
        piso := GREATEST(maxpos - n, 0);
        IF piso = 0 THEN
          last_hash := repeat('0', 64);
        ELSE
          SELECT row_hash INTO last_hash FROM audit_logs WHERE chain_pos = piso;
          IF last_hash IS NULL THEN
            RETURN QUERY SELECT v.ok, v.checked, v.first_bad_seq FROM audit_logs_verify_chain() v; RETURN;
          END IF;
        END IF;
        FOR r IN SELECT * FROM audit_logs WHERE chain_pos > piso ORDER BY chain_pos ASC LOOP
          cnt := cnt + 1;
          expected := encode(digest(last_hash || audit_logs_row_payload(r), 'sha256'), 'hex');
          IF r.prev_hash IS DISTINCT FROM last_hash OR r.row_hash IS DISTINCT FROM expected THEN
            RETURN QUERY SELECT false, cnt, r.chain_pos; RETURN;
          END IF;
          last_hash := r.row_hash;
        END LOOP;
        RETURN QUERY SELECT true, cnt, NULL::bigint;
      END $fn$;
    `);

    // ── 6. sela o que já existe (cauda pendente = 0 hoje, mas idempotente) ──
    await qr.query(`SELECT audit_logs_seal_pending(100000)`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(`SET LOCAL row_security = off`);
    // sela tudo antes de voltar as colunas para NOT NULL
    await qr.query(`SELECT audit_logs_seal_pending(1000000)`);

    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger
      LANGUAGE plpgsql AS $fn$
      BEGIN
        RAISE EXCEPTION 'audit_logs e imutavel (trilha forense) — % negado', TG_OP USING ERRCODE = 'insufficient_privilege';
      END $fn$;
    `);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs`);
    await qr.query(`DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable()`);
    await qr.query(`CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable()`);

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
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_seal_pending(integer)`);
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_unsealed_count()`);
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_guard()`);
    await qr.query(`DROP INDEX IF EXISTS idx_audit_logs_unsealed`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN chain_pos SET NOT NULL`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN prev_hash SET NOT NULL`);
    await qr.query(`ALTER TABLE audit_logs ALTER COLUMN row_hash  SET NOT NULL`);
    // verify_chain volta ao formato por chain_pos sem filtro (migr. 1700000141000)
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
}
