import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum DiariaStatus {
  PAGA = 'PAGA',
  PENDENTE = 'PENDENTE',
  ATRASADA = 'ATRASADA',
}

// Registro individual de pagamento de diária — motoristas no modelo de cobrança
// DAILY_FEE (DriverBillingPlan) pagam uma taxa fixa por dia trabalhado em vez de
// comissão por corrida. Uma linha por motorista por dia (UNIQUE driver_id+reference_date).
@Entity('driver_daily_payments')
export class DriverDailyPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'reference_date', type: 'date' })
  referenceDate: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  value: number;

  @Column({ type: 'enum', enum: DiariaStatus, default: DiariaStatus.PENDENTE })
  status: DiariaStatus;

  @Column({ name: 'paid_at', type: 'timestamp', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
