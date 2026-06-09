import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

export enum SubscriptionStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  EXPIRADO = 'EXPIRADO',
  CANCELADO = 'CANCELADO',
}

@Entity('driver_subscriptions')
export class DriverSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'plan_id' })
  planId: string;

  @Column({ name: 'started_at', type: 'timestamp' })
  startedAt: Date;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'enum', enum: SubscriptionStatus, default: SubscriptionStatus.ATIVO })
  status: SubscriptionStatus;
}
