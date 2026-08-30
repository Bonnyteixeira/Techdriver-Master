import { MigrationInterface, QueryRunner } from 'typeorm';

// Final Hardening & Closure Audit — item 1 do §10 do RBAC Platform Review.
//
// Remove os 4 valores LEGADOS de users_role_enum que não existem no enum
// canônico do TypeScript (src/roles/roles.enum.ts) e que nenhum código lê:
//   SUPERVISOR, OPERATOR, FINANCIAL, SUPPORT
//
// Postgres não remove valor de enum in-place — o tipo é recriado. Só a coluna
// users.role usa o tipo (confirmado por information_schema.columns).
//
// Guarda: aborta se houver QUALQUER usuário com um valor fora do conjunto
// canônico (0 hoje) — a reatribuição desses usuários é decisão de produto.
const CANONICO = [
  'MASTER_ADMIN', 'SUPER_ADMIN', 'FINANCIAL_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN',
  'TENANT_ADMIN', 'MANAGER', 'FRANCHISEE', 'DRIVER', 'PASSENGER',
];
// Conjunto anterior (para o down()) — canônico + os 4 legados, na ordem do banco.
const ANTERIOR = [
  'MASTER_ADMIN', 'SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR',
  'FINANCIAL', 'SUPPORT', 'DRIVER', 'PASSENGER', 'FRANCHISEE', 'FINANCIAL_ADMIN',
  'SUPPORT_ADMIN', 'AUDITOR_ADMIN',
];

async function recriarTipo(qr: QueryRunner, valores: string[]): Promise<void> {
  const lista = valores.map((v) => `'${v}'`).join(', ');
  await qr.query(`ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`);
  await qr.query(`ALTER TYPE "users_role_enum" RENAME TO "users_role_enum_old"`);
  await qr.query(`CREATE TYPE "users_role_enum" AS ENUM (${lista})`);
  await qr.query(
    `ALTER TABLE "users" ALTER COLUMN "role" TYPE "users_role_enum" USING "role"::text::"users_role_enum"`,
  );
  await qr.query(`ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'TENANT_ADMIN'`);
  await qr.query(`DROP TYPE "users_role_enum_old"`);
}

export class DropLegacyUserRoles1700000116000 implements MigrationInterface {
  name = 'DropLegacyUserRoles1700000116000';

  async up(qr: QueryRunner): Promise<void> {
    const foraDoCanonico: Array<{ role: string; n: string }> = await qr.query(
      `SELECT role::text AS role, COUNT(*)::text AS n
         FROM users
        WHERE role::text NOT IN (${CANONICO.map((v) => `'${v}'`).join(', ')})
        GROUP BY role`,
    );
    if (foraDoCanonico.length > 0) {
      const resumo = foraDoCanonico.map((l) => `${l.role}=${l.n}`).join(', ');
      throw new Error(
        `DropLegacyUserRoles: existem usuários com papéis fora do enum canônico (${resumo}). ` +
          `Reatribua-os a um papel canônico antes de rodar esta migration.`,
      );
    }
    await recriarTipo(qr, CANONICO);
  }

  async down(qr: QueryRunner): Promise<void> {
    // Restaura o tipo anterior (canônico + 4 legados). Reversível sem perda:
    // nenhum usuário usava os legados, então o USING cast não falha.
    await recriarTipo(qr, ANTERIOR);
  }
}
