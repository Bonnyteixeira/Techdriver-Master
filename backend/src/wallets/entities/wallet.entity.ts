import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum WalletOwnerType {
  DRIVER = 'DRIVER',
  TENANT = 'TENANT',
  // Carteira do passageiro (Gestão Operacional → app passageiro) — saldo
  // recarregado via Pix real (WalletTopup) e debitado como forma de
  // pagamento na corrida (ver Corrida.PagamentoMetodo.CARTEIRA_DIGITAL).
  PASSENGER = 'PASSENGER',
}

@Entity('wallets')
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'owner_id', unique: true })
  ownerId: string;

  @Column({ name: 'owner_type', type: 'enum', enum: WalletOwnerType })
  ownerType: WalletOwnerType;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  balance: number;

  @Column({ name: 'balance_blocked', type: 'decimal', precision: 12, scale: 2, default: 0 })
  balanceBlocked: number;

  @Column({ name: 'pix_key', nullable: true })
  pixKey: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
