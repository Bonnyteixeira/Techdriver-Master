import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum RoyaltyType {
  PERCENTUAL = 'PERCENTUAL',
  FIXED      = 'FIXED',
  HYBRID     = 'HYBRID',
}

@Entity('franchisee_royalties')
export class FranchiseeRoyalty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'royalty_type', type: 'enum', enum: RoyaltyType, default: RoyaltyType.PERCENTUAL })
  royaltyType: RoyaltyType;

  // Percentual sobre o faturamento bruto da franquia (0–100). Usado em PERCENTUAL e HYBRID.
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  percentual: number;

  // Valor fixo mensal em R$. Usado em FIXED e HYBRID (somado ao percentual).
  @Column({ name: 'fixed_amount', type: 'decimal', precision: 10, scale: 2, default: 0 })
  fixedAmount: number;

  // ─── Contrato comercial franquia <-> Matriz (wizard etapa "Contrato Comercial") ───
  @Column({ name: 'setup_fee', type: 'decimal', precision: 10, scale: 2, default: 0 })
  setupFee: number;

  // Mensalidade de plataforma — distinta do fixedAmount do royalty (que é o componente fixo da fórmula de cálculo).
  @Column({ name: 'monthly_fee', type: 'decimal', precision: 10, scale: 2, default: 0 })
  monthlyFee: number;

  @Column({ name: 'contract_term', nullable: true })
  contractTerm: string;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate: string;

  @Column({ name: 'renewal_date', type: 'date', nullable: true })
  renewalDate: string;

  @Column({ name: 'auto_renew', default: false })
  autoRenew: boolean;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
