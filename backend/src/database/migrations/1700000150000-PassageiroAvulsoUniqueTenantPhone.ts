import { MigrationInterface, QueryRunner } from 'typeorm';

// Remediação Central de Atendimento — prova de concorrência (harness
// gate-central-atendimento/concorrencia.ts) achou uma corrida real:
// N chamadas simultâneas de findOrCreateAvulso() para o mesmo (tenant, phone)
// criavam N passageiros avulsos duplicados (read-then-insert sem trava).
//
// Índice único PARCIAL — só passageiros avulsos (sem conta no app). Passageiros
// normais (com login) não são afetados: dois app-users podem, hoje, coexistir
// com o mesmo telefone (fluxo de troca de telefone com OTP), então NÃO se impõe
// unicidade global de phone aqui. O `WHERE avulso = true AND deleted_at IS NULL`
// isola a garantia ao público da Central.
export class PassageiroAvulsoUniqueTenantPhone1700000150000 implements MigrationInterface {
  name = 'PassageiroAvulsoUniqueTenantPhone1700000150000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`SET LOCAL statement_timeout = 0`);
    // Colapsa duplicatas pré-existentes (mantém a mais antiga) antes de criar o índice.
    await qr.query(`
      WITH ranked AS (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY tenant_id, phone ORDER BY created_at ASC) AS rn
        FROM passageiros
        WHERE avulso = true AND deleted_at IS NULL AND phone IS NOT NULL
      )
      UPDATE passageiros p SET deleted_at = now()
      FROM ranked r WHERE p.id = r.id AND r.rn > 1
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_passageiros_avulso_tenant_phone
      ON passageiros (tenant_id, phone)
      WHERE avulso = true AND deleted_at IS NULL AND phone IS NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_passageiros_avulso_tenant_phone`);
  }
}
