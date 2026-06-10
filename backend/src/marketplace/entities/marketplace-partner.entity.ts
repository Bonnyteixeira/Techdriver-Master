import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

// Categorias definidas explicitamente em doc/17 §Fase 7 — Marketplace
export enum PartnerCategory {
  OFICINA             = 'OFICINA',
  LAVA_RAPIDO         = 'LAVA_RAPIDO',
  SEGURADORA          = 'SEGURADORA',
  RASTREADOR          = 'RASTREADOR',
  PECAS_AUTOMOTIVAS   = 'PECAS_AUTOMOTIVAS',
  BENEFICIOS_MOTORISTA = 'BENEFICIOS_MOTORISTA',
}

export enum PartnerStatus {
  PENDENTE  = 'PENDENTE',
  ATIVO     = 'ATIVO',
  SUSPENSO  = 'SUSPENSO',
  ENCERRADO = 'ENCERRADO',
}

@Entity('marketplace_partners')
export class MarketplacePartner {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: PartnerCategory })
  category: PartnerCategory;

  @Column({ type: 'enum', enum: PartnerStatus, default: PartnerStatus.PENDENTE })
  status: PartnerStatus;

  @Column({ name: 'contact_email' })
  contactEmail: string;

  @Column({ name: 'contact_phone', nullable: true })
  contactPhone: string;

  @Column({ nullable: true })
  description: string;

  @Column({ name: 'website_url', nullable: true })
  websiteUrl: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
