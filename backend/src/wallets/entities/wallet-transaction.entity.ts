import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum TransactionType {
  CREDITO = 'CREDITO',
  DEBITO = 'DEBITO',
  SAQUE = 'SAQUE',
  ESTORNO = 'ESTORNO',
  COMISSAO = 'COMISSAO',
  ROYALTY = 'ROYALTY',
  // Valor já existe no tipo enum do Postgres desde a criação original da
  // tabela (1700000002000-CreateFinancialTables) — só nunca tinha sido
  // declarado aqui (ver nota em 1700000046000-FixWalletTransactionsTypeEnumDrift).
  // Usado pelo Centro de Indicações (backend/src/referrals) para creditar
  // bonificação de indicação na Carteira do motorista.
  BONUS = 'BONUS',
  // Motor de Cashback da Carteira do Passageiro (backend/src/marketing —
  // MarketingService.aplicarCashbackSeElegivel, chamado por
  // CorridasService.finalizar()). Novo valor real no enum do Postgres — ver
  // migration AddCashbackWalletSupport1700000098000 (ALTER TYPE ADD VALUE).
  CASHBACK = 'CASHBACK',
}

export enum TransactionStatus {
  PENDENTE = 'PENDENTE',
  CONCLUIDO = 'CONCLUIDO',
  FALHA = 'FALHA',
  CANCELADO = 'CANCELADO',
}

@Entity('wallet_transactions')
export class WalletTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'enum', enum: TransactionType })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  // Coluna existe desde a migration original (1700000002000-CreateFinancialTables,
  // NOT NULL sem default) mas nunca tinha sido mapeada na entity nem populada em
  // nenhum service — achado via homologação E2E real (Fase 2 de certificação):
  // toda escrita real em wallet_transactions violava essa constraint contra o
  // Postgres de verdade, mascarado porque os testes unitários usam repositório
  // mockado e nunca tocam a constraint real. Settlement/Royalties/Saque/Ajuste/
  // Estorno estavam 100% quebrados ponta a ponta apesar de 81/81 testes verdes.
  @Column({ name: 'balance_after', type: 'decimal', precision: 12, scale: 2 })
  balanceAfter: number;

  @Column({ type: 'enum', enum: TransactionStatus, default: TransactionStatus.PENDENTE })
  status: TransactionStatus;

  @Column({ name: 'reference_id', nullable: true })
  referenceId: string;

  @Column({ nullable: true })
  description: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
