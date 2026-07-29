import { MigrationInterface, QueryRunner } from 'typeorm';

// Achado durante a validação do módulo Gestão Operacional: o enum real no
// Postgres pra wallet_transactions.type (CREDITO/DEBITO/SAQUE/REEMBOLSO/TAXA/
// BONUS/AJUSTE, de 1700000002000-CreateFinancialTables) nunca foi atualizado
// junto com a entidade TypeScript WalletTransaction/TransactionType
// (CREDITO/DEBITO/SAQUE/ESTORNO/COMISSAO/ROYALTY) — schema drift pré-existente,
// não causado por este módulo, só exposto por ele (as novas queries de
// Gestão Operacional são o primeiro código a de fato gravar/filtrar por
// COMISSAO/ROYALTY). Código é autoridade (CLAUDE.md) — adiciona os valores
// que faltam; os 4 valores legados (REEMBOLSO/TAXA/BONUS/AJUSTE) ficam no
// tipo mas sem uso, inofensivos.
export class FixWalletTransactionsTypeEnumDrift1700000046000 implements MigrationInterface {
  name = 'FixWalletTransactionsTypeEnumDrift1700000046000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TYPE wallet_transactions_type_enum ADD VALUE IF NOT EXISTS 'ESTORNO';`);
    await qr.query(`ALTER TYPE wallet_transactions_type_enum ADD VALUE IF NOT EXISTS 'COMISSAO';`);
    await qr.query(`ALTER TYPE wallet_transactions_type_enum ADD VALUE IF NOT EXISTS 'ROYALTY';`);
  }

  async down(_qr: QueryRunner): Promise<void> {
    // Postgres não suporta DROP VALUE — sem down real (mesma limitação já
    // documentada em 1700000043000). Reverter exigiria recriar o tipo do zero.
  }
}
