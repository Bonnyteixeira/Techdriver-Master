import { MigrationInterface, QueryRunner } from 'typeorm';

// Hardening do módulo Veículos (auditoria ofensiva V-02):
//
//  V-02 — identidade veicular única. `placa`, `renavam` e `chassi` não tinham
//         NENHUMA constraint no banco (só a aplicação checava `placa`, e só no
//         POST). Um PATCH gravava placa/RENAVAM/chassi já existentes, e uma
//         race condition poderia driblar até a validação de aplicação.
//
//  Índices únicos PARCIAIS: só entre veículos vivos (`deleted_at IS NULL`) e,
//  para renavam/chassi, só quando preenchidos (`IS NOT NULL AND <> ''`) —
//  cadastros antigos sem esses campos não são bloqueados, e recriar uma placa
//  já soft-deleted continua permitido.
//
//  Guarda defensiva: se já existir duplicidade entre veículos vivos, a
//  migration ABORTA com mensagem clara (decisão manual) em vez de falhar no
//  meio da criação do índice.
export class HardenVeiculosIdentity1700000114000 implements MigrationInterface {
  name = 'HardenVeiculosIdentity1700000114000';

  async up(qr: QueryRunner): Promise<void> {
    for (const campo of ['placa', 'renavam', 'chassi']) {
      const cond =
        campo === 'placa'
          ? `deleted_at IS NULL`
          : `deleted_at IS NULL AND ${campo} IS NOT NULL AND ${campo} <> ''`;
      const dupes: Array<{ n: string }> = await qr.query(
        `SELECT COUNT(*)::text AS n FROM (
           SELECT ${campo} FROM veiculos WHERE ${cond}
           GROUP BY ${campo} HAVING COUNT(*) > 1
         ) d`,
      );
      if (Number(dupes[0]?.n ?? 0) > 0) {
        throw new Error(
          `HardenVeiculosIdentity: existem ${dupes[0].n} valor(es) de "${campo}" duplicado(s) entre veículos ativos. ` +
            `Resolva as duplicatas (renomear/soft-delete) antes de rodar esta migration.`,
        );
      }
    }

    await qr.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_veiculos_placa_ativa
         ON veiculos (placa) WHERE deleted_at IS NULL`,
    );
    await qr.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_veiculos_renavam_ativo
         ON veiculos (renavam) WHERE deleted_at IS NULL AND renavam IS NOT NULL AND renavam <> ''`,
    );
    await qr.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_veiculos_chassi_ativo
         ON veiculos (chassi) WHERE deleted_at IS NULL AND chassi IS NOT NULL AND chassi <> ''`,
    );
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS uq_veiculos_placa_ativa`);
    await qr.query(`DROP INDEX IF EXISTS uq_veiculos_renavam_ativo`);
    await qr.query(`DROP INDEX IF EXISTS uq_veiculos_chassi_ativo`);
  }
}
