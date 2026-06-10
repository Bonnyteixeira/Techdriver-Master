import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum TenantType {
  PROPRIA = 'PROPRIA',
  FRANQUIA = 'FRANQUIA',
  WHITE_LABEL = 'WHITE_LABEL',
}

export enum TenantStatus {
  PENDENTE = 'PENDENTE',
  EM_ANALISE = 'EM_ANALISE',
  ATIVO = 'ATIVO',
  SUSPENSO = 'SUSPENSO',
  BLOQUEADO = 'BLOQUEADO',
  ENCERRADO = 'ENCERRADO',
}

@Entity('tenants')
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ name: 'tenant_type', type: 'enum', enum: TenantType, default: TenantType.FRANQUIA })
  tenantType: TenantType;

  @Column({ type: 'enum', enum: TenantStatus, default: TenantStatus.PENDENTE })
  status: TenantStatus;

  @Column({ nullable: true })
  document: string;

  @Column({ name: 'contact_email' })
  contactEmail: string;

  @Column({ name: 'contact_phone', nullable: true })
  contactPhone: string;

  @Column({ nullable: true })
  address: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  state: string;

  @Column({ default: 'BR' })
  country: string;

  @Column({ name: 'app_name', nullable: true })
  appName: string;

  @Column({ name: 'logo_url', nullable: true })
  logoUrl: string;

  @Column({ name: 'icon_url', nullable: true })
  iconUrl: string;

  @Column({ name: 'splash_url', nullable: true })
  splashUrl: string;

  @Column({ name: 'primary_color', default: '#0055FF' })
  primaryColor: string;

  @Column({ name: 'secondary_color', default: '#111111' })
  secondaryColor: string;

  @Column({ name: 'accent_color', nullable: true })
  accentColor: string;

  @Column({ name: 'font_family', default: 'Inter' })
  fontFamily: string;

  @Column({ name: 'suspension_reason', nullable: true })
  suspensionReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
