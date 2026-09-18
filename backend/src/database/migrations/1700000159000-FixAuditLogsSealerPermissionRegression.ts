import { MigrationInterface, QueryRunner } from 'typeorm';

// Achado I (Serviços Personalizados, Missão Enterprise Gold) — causa raiz
// real, confirmada ao vivo nos logs do backend: "permission denied for
// table audit_logs" disparado a cada 1s pelo AuditLogsSealerService.
//
// Duas migrations legítimas e já certificadas entraram em conflito:
//  • 1700000122000 (Gate 6, F-04 menor privilégio): REVOKE UPDATE/DELETE/
//    TRUNCATE ON audit_logs FROM techdriver_app (papel de aplicação).
//  • 1700000145000 (Gate Tarifas Dinâmicas, Achado 3/10): selagem
//    assíncrona via audit_logs_seal_pending(), que faz UPDATE audit_logs
//    SET chain_pos/prev_hash/row_hash — chamada pelo AuditLogsSealerService,
//    que roda como techdriver_app (o papel de conexão real do backend,
//    ver APP_DB_USERNAME no docker-compose).
//
// A função não é SECURITY DEFINER, então roda com o privilégio de quem a
// CHAMA (techdriver_app) — que não tem mais UPDATE. Resultado real
// observado: 760 linhas presas sem selar, indefinidamente, desde a
// aplicação do Gate 6. audit_logs_guard() já restringe corretamente o QUE
// uma selagem pode alterar (só chain_pos/prev_hash/row_hash de uma linha
// ainda não selada); o que faltava era o próprio privilégio de UPDATE
// chegar à função. Torná-la SECURITY DEFINER (dona: techdriver, que nunca
// perdeu UPDATE) resolve exatamente esse gap, sem reabrir UPDATE/DELETE
// genérico pra techdriver_app — a superfície continua sendo só o que o
// corpo desta função (fixo, sem SQL dinâmico) e o trigger de guarda juntos
// permitem. `SET search_path` fixo evita o clássico sequestro de search_path
// de funções SECURITY DEFINER.
export class FixAuditLogsSealerPermissionRegression1700000159000 implements MigrationInterface {
  name = 'FixAuditLogsSealerPermissionRegression1700000159000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER FUNCTION audit_logs_seal_pending(integer) SECURITY DEFINER SET search_path = public, pg_temp;
    `);
    await queryRunner.query(`
      ALTER FUNCTION audit_logs_unsealed_count() SECURITY DEFINER SET search_path = public, pg_temp;
    `);
    // Sela imediatamente a cauda presa desde o Gate 6 — nunca reescreve um
    // hash retroativo inventado: só executa a MESMA função de selagem real
    // que qualquer escrita nova já usaria, agora que ela tem privilégio.
    await queryRunner.query(`SELECT audit_logs_seal_pending(100000);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER FUNCTION audit_logs_seal_pending(integer) SECURITY INVOKER RESET search_path;`);
    await queryRunner.query(`ALTER FUNCTION audit_logs_unsealed_count() SECURITY INVOKER RESET search_path;`);
  }
}
