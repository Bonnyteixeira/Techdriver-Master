import { MigrationInterface, QueryRunner } from 'typeorm';

// Fluxo operacional de aprovação de cadastro de motorista (Master → Motoristas
// → Aprovações): PENDENTE → EM_ANALISE → (DOCUMENTACAO_PENDENTE ⇄
// AGUARDANDO_CORRECAO) → ATIVO (aprovado) | REPROVADO. `REPROVADO` já existia
// no tipo do Postgres (drift — nunca tinha sido declarado na entity
// TypeScript; adicionado aqui junto com os dois valores que faltavam de
// verdade). ALTER TYPE ADD VALUE não pode rodar dentro de uma transação
// (Postgres) nem ser revertido — down() é só documental.
export class AddApprovalStatusesToMotoristas1700000061000 implements MigrationInterface {
  name = 'AddApprovalStatusesToMotoristas1700000061000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE "motoristas_status_enum" ADD VALUE IF NOT EXISTS 'DOCUMENTACAO_PENDENTE'`);
    await qr.query(`ALTER TYPE "motoristas_status_enum" ADD VALUE IF NOT EXISTS 'AGUARDANDO_CORRECAO'`);
  }

  async down(): Promise<void> {
    // Não reversível: Postgres não suporta remover valor de enum sem recriar
    // o tipo. Mesma limitação de 1700000046000-FixWalletTransactionsTypeEnumDrift.
  }
}
