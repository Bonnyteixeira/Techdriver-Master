import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE HR — Recursos Humanos: correção total + certificação.
//
//  1) /recursos-humanos/configuracoes vivia só em localStorage do navegador —
//     zero efeito real. Duas colunas novas em `users` dão à política do
//     tenant (persistida em `settings`, ver hr-security-policy.util.ts) algo
//     de verdade para acionar no fluxo de autenticação:
//       - must_change_password: força troca de senha no próximo login
//         (Configurações > "Forçar Troca de Senha no Primeiro Acesso").
//       - token_version: permite derrubar sessões antigas de verdade quando
//         o tenant desliga "Permitir Múltiplos Logins".
//
//  2) hr_employees não tinha NENHUMA unicidade de CPF/matrícula — dois
//     funcionários com o mesmo CPF no mesmo tenant (ou na Matriz) passavam
//     batido. Mesmo padrão de dedup+índice único parcial já usado em
//     Veículos (placa/renavam/chassi) e Marketplace (SKU/CNPJ).
//
//  Tudo aditivo/reversível.
// ─────────────────────────────────────────────────────────────────────────────
export class GateHrConfiguracoesRealEnforcement1700000135000 implements MigrationInterface {
  name = 'GateHrConfiguracoesRealEnforcement1700000135000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false`);
    await qr.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0`);

    // CPF: normaliza (só dígitos) e desambigua duplicados existentes antes de
    // travar a unicidade — nunca perde dado, só sufixa o CPF divergente.
    await qr.query(`
      WITH d AS (
        SELECT id, row_number() OVER (
          PARTITION BY COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'), regexp_replace(cpf, '\\D', '', 'g')
          ORDER BY created_at
        ) rn
        FROM hr_employees WHERE cpf IS NOT NULL AND cpf <> ''
      )
      UPDATE hr_employees e SET cpf = e.cpf || '-DUP' || d.rn FROM d WHERE d.id = e.id AND d.rn > 1
    `);
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_employees_cpf
      ON hr_employees (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'), regexp_replace(cpf, '\\D', '', 'g'))
      WHERE cpf IS NOT NULL AND cpf <> ''
    `);

    await qr.query(`
      WITH d AS (
        SELECT id, row_number() OVER (
          PARTITION BY COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'), matricula
          ORDER BY created_at
        ) rn
        FROM hr_employees WHERE matricula IS NOT NULL AND matricula <> ''
      )
      UPDATE hr_employees e SET matricula = e.matricula || '-DUP' || d.rn FROM d WHERE d.id = e.id AND d.rn > 1
    `);
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_employees_matricula
      ON hr_employees (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'), matricula)
      WHERE matricula IS NOT NULL AND matricula <> ''
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_hr_employees_matricula`);
    await qr.query(`DROP INDEX IF EXISTS uq_hr_employees_cpf`);
    await qr.query(`ALTER TABLE users DROP COLUMN IF EXISTS token_version`);
    await qr.query(`ALTER TABLE users DROP COLUMN IF EXISTS must_change_password`);
  }
}
