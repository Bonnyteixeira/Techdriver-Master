import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('pricing_rules')
export class PricingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'base_fare', type: 'decimal', precision: 10, scale: 2 })
  baseFare: number;

  @Column({ name: 'price_per_km', type: 'decimal', precision: 10, scale: 4 })
  pricePerKm: number;

  @Column({ name: 'price_per_minute', type: 'decimal', precision: 10, scale: 4 })
  pricePerMinute: number;

  @Column({ name: 'minimum_fare', type: 'decimal', precision: 10, scale: 2 })
  minimumFare: number;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
