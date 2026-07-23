import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum BillingType {
  COMMISSION = 'COMMISSION',
  DAILY_FEE = 'DAILY_FEE',
  MONTHLY_SUBSCRIPTION = 'MONTHLY_SUBSCRIPTION',
  HYBRID = 'HYBRID',
}

@Entity('driver_billing_plans')
export class DriverBillingPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  name: string;

  @Column({ name: 'billing_type', type: 'enum', enum: BillingType })
  billingType: BillingType;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  value: number;

  // Segundo valor usado apenas em HYBRID (ex.: percentual quando `value` já representa o fixo, ou vice-versa).
  @Column({ name: 'secondary_value', type: 'decimal', precision: 10, scale: 2, nullable: true })
  secondaryValue: number | null;

  // Configuração livre de meios de pagamento/parcelamento/repasse de juros definida no wizard de franquia.
  @Column({ name: 'payment_config', type: 'jsonb', nullable: true })
  paymentConfig: Record<string, unknown> | null;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
