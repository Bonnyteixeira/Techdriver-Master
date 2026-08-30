import { MigrationInterface, QueryRunner } from 'typeorm';

// RBAC Platform Review — achado RBAC-01 (drift entre o enum de papéis do banco
// e o enum canônico do código, src/roles/roles.enum.ts — o canônico é o TS,
// ver CLAUDE.md "the roles enum below is canonical").
//
// Antes desta migration:
//   Postgres users_role_enum : MASTER_ADMIN, SUPER_ADMIN, TENANT_ADMIN, MANAGER,
//                              SUPERVISOR, OPERATOR, FINANCIAL, SUPPORT, DRIVER,
//                              PASSENGER, FRANCHISEE
//   TypeScript Role          : MASTER_ADMIN, SUPER_ADMIN, FINANCIAL_ADMIN,
//                              SUPPORT_ADMIN, AUDITOR_ADMIN, TENANT_ADMIN,
//                              MANAGER, FRANCHISEE, DRIVER, PASSENGER
//
// Consequência: FINANCIAL_ADMIN / SUPPORT_ADMIN / AUDITOR_ADMIN eram referenciados
// em ~30 módulos (@Roles(), ADMIN_ROLES, *_ROLES) mas NENHUM usuário podia
// tê-los — os grants ficavam mortos (fail-closed: alguns endpoints colapsavam
// para MASTER_ADMIN apenas). E, se o enum fosse "corrigido" no futuro sem uma
// revisão de todos os ADMIN_ROLES, os 3 papéis ganhariam acesso amplo de uma vez.
//
// Esta migration adiciona (additivo, seguro) os 3 valores canônicos. Nenhum
// usuário atual muda de acesso — o provisionamento (seeds, RH, Contabilidade)
// nunca emitiu esses papéis; a migration só os torna ATRIBUÍVEIS, alinhando
// banco e código.
//
// Os 4 valores legados (SUPERVISOR, OPERATOR, FINANCIAL, SUPPORT) NÃO são
// removidos aqui — remover valor de enum no Postgres exige recriar o tipo
// (operação pesada, toca toda coluna que o usa). Ficam como órfãos
// confirmados (0 usuários, ausentes do enum TS, não atribuíveis pela UI) para
// uma migration de limpeza dedicada. Nenhum código lê esses valores.
export class ReconcileUsersRoleEnum1700000115000 implements MigrationInterface {
  name = 'ReconcileUsersRoleEnum1700000115000';

  async up(qr: QueryRunner): Promise<void> {
    // Guarda: se algum usuário tiver um dos papéis legados, aborta — a decisão
    // de migrar esse usuário (para qual papel canônico?) é de produto, não
    // automática.
    const legados: Array<{ role: string; n: string }> = await qr.query(
      `SELECT role::text AS role, COUNT(*)::text AS n
         FROM users
        WHERE role::text IN ('SUPERVISOR', 'OPERATOR', 'FINANCIAL', 'SUPPORT')
        GROUP BY role`,
    );
    if (legados.length > 0) {
      const resumo = legados.map((l) => `${l.role}=${l.n}`).join(', ');
      throw new Error(
        `ReconcileUsersRoleEnum: existem usuários com papéis legados (${resumo}). ` +
          `Reatribua-os a um papel canônico (TENANT_ADMIN/MANAGER/SUPPORT_ADMIN/…) antes de rodar.`,
      );
    }

    for (const valor of ['FINANCIAL_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN']) {
      await qr.query(`ALTER TYPE users_role_enum ADD VALUE IF NOT EXISTS '${valor}'`);
    }
  }

  async down(): Promise<void> {
    // Remover valor de enum no Postgres exige recriar o tipo. `down()` deixado
    // como no-op deliberado: reverter tornaria FINANCIAL_ADMIN/SUPPORT_ADMIN/
    // AUDITOR_ADMIN inválidos de novo e quebraria qualquer usuário já atribuído.
    // Para reverter de fato, escrever uma migration própria que recria o tipo.
  }
}
