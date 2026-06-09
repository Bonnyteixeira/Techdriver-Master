import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum CityStatus {
  ATIVA = 'ATIVA',
  INATIVA = 'INATIVA',
  ENCERRADA = 'ENCERRADA',
}

export enum CityType {
  PROPRIA = 'PROPRIA',
  FRANQUIA = 'FRANQUIA',
  WHITE_LABEL = 'WHITE_LABEL',
}

@Entity('cities')
export class City {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ length: 2 })
  state: string;

  @Column({ default: 'BR' })
  country: string;

  @Column({ name: 'city_type', type: 'enum', enum: CityType, default: CityType.FRANQUIA })
  cityType: CityType;

  @Column({ type: 'enum', enum: CityStatus, default: CityStatus.ATIVA })
  status: CityStatus;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'radius_km', type: 'float', default: 30 })
  radiusKm: number;

  @Column({ name: 'suspension_reason', nullable: true })
  suspensionReason: string;

  @Column({ nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
