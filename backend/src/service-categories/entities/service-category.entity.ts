import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum ServiceType {
  PASSENGER = 'PASSENGER',
  MOTOTAXI = 'MOTOTAXI',
  DELIVERY = 'DELIVERY',
  CORPORATE = 'CORPORATE',
  SCHEDULED = 'SCHEDULED',
}

export enum VehicleType {
  CARRO = 'CARRO',
  MOTO = 'MOTO',
  SUV = 'SUV',
  VAN = 'VAN',
  TAXI = 'TAXI',
  UTILITARIO = 'UTILITARIO',
  OUTRO = 'OUTRO',
}

@Entity('service_categories')
export class ServiceCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // CAT-10 — passou a NOT NULL + FK pra tenants (migration 1700000113000).
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ name: 'service_type', type: 'enum', enum: ServiceType, default: ServiceType.PASSENGER })
  serviceType: ServiceType;

  @Column({ name: 'vehicle_type', type: 'enum', enum: VehicleType, default: VehicleType.CARRO })
  vehicleType: VehicleType;

  @Column({ name: 'base_fare', type: 'decimal', precision: 10, scale: 2, default: 0 })
  baseFare: number;

  @Column({ name: 'price_per_km', type: 'decimal', precision: 10, scale: 4, default: 0 })
  pricePerKm: number;

  @Column({ name: 'price_per_minute', type: 'decimal', precision: 10, scale: 4, default: 0 })
  pricePerMinute: number;

  @Column({ name: 'minimum_fare', type: 'decimal', precision: 10, scale: 2, default: 0 })
  minimumFare: number;

  @Column({ name: 'included_distance_km', type: 'decimal', precision: 10, scale: 2, default: 0 })
  includedDistanceKm: number;

  @Column({ name: 'included_time_minutes', type: 'int', default: 0 })
  includedTimeMinutes: number;

  @Column({ name: 'icon_url', nullable: true })
  iconUrl: string;

  @Column({ name: 'image_url', nullable: true })
  imageUrl: string;

  @Column({ name: 'main_image_url', nullable: true })
  mainImageUrl: string;

  @Column({ name: 'gallery_images', type: 'jsonb', nullable: true })
  galleryImages: string[];

  @Column({ name: 'primary_color', nullable: true })
  primaryColor: string;

  @Column({ name: 'secondary_color', nullable: true })
  secondaryColor: string;

  @Column({ name: 'tolerance_minutes', type: 'int', default: 0 })
  toleranceMinutes: number;

  @Column({ name: 'wait_fee_per_minute', type: 'decimal', precision: 10, scale: 2, default: 0 })
  waitFeePerMinute: number;

  @Column({ name: 'max_wait_minutes', type: 'int', default: 0 })
  maxWaitMinutes: number;

  @Column({ name: 'cancellation_fee', type: 'decimal', precision: 10, scale: 2, default: 0 })
  cancellationFee: number;

  @Column({ name: 'free_cancellation_minutes', type: 'int', default: 0 })
  freeCancellationMinutes: number;

  @Column({ name: 'allows_intercity', default: false })
  allowsIntercity: boolean;

  @Column({ name: 'allows_interstate', default: false })
  allowsInterstate: boolean;

  @Column({ name: 'requires_manual_approval', default: false })
  requiresManualApproval: boolean;

  @Column({ default: true })
  active: boolean;

  @Column({ name: 'allows_scheduling', default: false })
  allowsScheduling: boolean;

  @Column({ name: 'max_weight_kg', type: 'decimal', precision: 8, scale: 2, nullable: true })
  maxWeightKg: number;

  // RN-077 — o que o passageiro vê antes de pedir (migration 1700000232000).
  // NULL = não informado pela franquia.
  @Column({ name: 'max_passengers', type: 'int', nullable: true })
  maxPassengers: number | null;

  @Column({ name: 'max_luggage', type: 'int', nullable: true })
  maxLuggage: number | null;

  @Column({ name: 'allows_pets', default: false })
  allowsPets: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // CAT-02 — soft delete. TypeORM exclui automaticamente linhas com
  // deleted_at != NULL de find/findOne (salvo withDeleted: true).
  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date | null;
}
