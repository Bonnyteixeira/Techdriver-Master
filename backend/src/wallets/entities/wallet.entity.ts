import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum WalletOwnerType {
  DRIVER = 'DRIVER',
  TENANT = 'TENANT',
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
