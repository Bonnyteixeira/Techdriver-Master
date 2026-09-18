import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Tarifas Dinâmicas — Achado 9 (observabilidade enterprise).
//
// `audit_logs_verify_chain()` percorre a cadeia INTEIRA — em escala nacional
// (milhões de linhas) isso é caro demais para um scrape de métrica a cada 60s.
//
// `audit_logs_verify_chain_tail(n)` verifica só as ÚLTIMAS n linhas: ancora o
// `last_hash` na linha imediatamente anterior à janela (chain_pos = piso) e
// caminha para frente checando `prev_hash[i] == row_hash[i-1]` e o recômputo
// determinístico de `row_hash`. Custo O(n), constante independentemente do
// tamanho da tabela — próprio para o gauge `dynamic_fare_hash_chain_ok`, que o
// backend seta a cada 60s. A verificação FULL continua disponível (auditoria
// forense / cron diário).
export class GateAuditChainTailVerify1700000144000 implements MigrationInterface {
  name = 'GateAuditChainTailVerify1700000144000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL row_security = off`);
    await qr.query(`
      CREATE OR REPLACE FUNCTION audit_logs_verify_chain_tail(n integer)
      RETURNS TABLE(ok boolean, checked bigint, first_bad_pos bigint)
      LANGUAGE plpgsql AS $fn$
      DECLARE
        r audit_logs%ROWTYPE;
        expected char(64);
        last_hash char(64);
        piso bigint;
        maxpos bigint;
        cnt bigint := 0;
      BEGIN
        SELECT COALESCE(MAX(chain_pos), 0) INTO maxpos FROM audit_logs;
        IF maxpos = 0 THEN
          RETURN QUERY SELECT true, 0::bigint, NULL::bigint; RETURN;
        END IF;
        piso := GREATEST(maxpos - n, 0);
        -- âncora: row_hash da linha logo antes da janela (ou o hash-zero se a janela começa no início)
        IF piso = 0 THEN
          last_hash := repeat('0', 64);
        ELSE
          SELECT row_hash INTO last_hash FROM audit_logs WHERE chain_pos = piso;
          IF last_hash IS NULL THEN
            -- lacuna de chain_pos (não deveria ocorrer): cai para verificação completa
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
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP FUNCTION IF EXISTS audit_logs_verify_chain_tail(integer)`);
  }
}
