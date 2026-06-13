import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum ServiceType {
  PASSENGER = 'PASSENGER',
  MOTOTAXI = 'MOTOTAXI',
  DELIVERY = 'DELIVERY',
  CORPORATE = 'CORPORATE',
  SCHEDULED = 'SCHEDULED',
}

@Entity('service_categories')
export class ServiceCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ name: 'service_type', type: 'enum', enum: ServiceType, default: ServiceType.PASSENGER })
  serviceType: ServiceType;

  @Column({ name: 'base_fare', type: 'decimal', precision: 10, scale: 2, default: 0 })
  baseFare: number;

  @Column({ name: 'price_per_km', type: 'decimal', precision: 10, scale: 4, default: 0 })
  pricePerKm: number;

  @Column({ name: 'price_per_minute', type: 'decimal', precision: 10, scale: 4, default: 0 })
  pricePerMinute: number;

  @Column({ name: 'minimum_fare', type: 'decimal', precision: 10, scale: 2, default: 0 })
  minimumFare: number;

  @Column({ name: 'icon_url', nullable: true })
  iconUrl: string;

  @Column({ default: true })
  active: boolean;

  @Column({ name: 'allows_scheduling', default: false })
  allowsScheduling: boolean;

  @Column({ name: 'max_weight_kg', type: 'decimal', precision: 8, scale: 2, nullable: true })
  maxWeightKg: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
