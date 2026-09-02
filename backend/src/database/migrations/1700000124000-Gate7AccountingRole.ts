import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 7 (CTB-001) — papel CONTADOR para o escritório de contabilidade externo.
//
//  Antes: o login provisionado para um escritório (AccountingFirm.possuiAcesso)
//  recebia Role.TENANT_ADMIN (perfil "CONTADOR") ou Role.MANAGER — papéis que
//  operam a franquia inteira, incluindo escrever na Controladoria (fechar
//  período, editar config fiscal, criar lançamentos), gestão operacional, etc.
//  — tudo que é gated apenas por @Roles(TENANT_ADMIN) sem @RequireModule.
//
//  Agora: papel CONTADOR, aceito SÓ nas rotas de leitura de accounting.controller.
//  O RolesGuard barra em qualquer outro controller (papel ausente do @Roles()).
//
//  recriarTipo() reconstrói o enum em ordem canônica — sem a restrição de
//  transação do `ALTER TYPE ... ADD VALUE`. Só users.role usa o tipo.
// ─────────────────────────────────────────────────────────────────────────────
const CANONICO = [
  'MASTER_ADMIN', 'SUPER_ADMIN', 'FINANCIAL_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN',
  'TENANT_ADMIN', 'MANAGER', 'FRANCHISEE', 'CONTADOR', 'DRIVER', 'PASSENGER',
];
const ANTERIOR = [
  'MASTER_ADMIN', 'SUPER_ADMIN', 'FINANCIAL_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN',
  'TENANT_ADMIN', 'MANAGER', 'FRANCHISEE', 'DRIVER', 'PASSENGER',
];

async function recriarTipo(qr: QueryRunner, valores: string[]): Promise<void> {
  const lista = valores.map((v) => `'${v}'`).join(', ');
  await qr.query(`ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`);
  await qr.query(`ALTER TYPE "users_role_enum" RENAME TO "users_role_enum_old"`);
  await qr.query(`CREATE TYPE "users_role_enum" AS ENUM (${lista})`);
  await qr.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE "users_role_enum" USING "role"::text::"users_role_enum"`);
  await qr.query(`ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'TENANT_ADMIN'`);
  await qr.query(`DROP TYPE "users_role_enum_old"`);
}

export class Gate7AccountingRole1700000124000 implements MigrationInterface {
  name = 'Gate7AccountingRole1700000124000';

  async up(qr: QueryRunner): Promise<void> {
    await recriarTipo(qr, CANONICO);
  }

  async down(qr: QueryRunner): Promise<void> {
    const orfaos = await qr.query(`SELECT count(*)::int c FROM users WHERE role = 'CONTADOR'`);
    if (Number(orfaos?.[0]?.c ?? 0) > 0) {
      throw new Error('Existem usuários com role=CONTADOR — reatribua antes de reverter.');
    }
    await recriarTipo(qr, ANTERIOR);
  }
}
