import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

// Categorias definidas explicitamente em doc/17 §Fase 7 — Marketplace
// (ampliadas para cobrir o hub comercial completo do módulo Marketplace)
export enum PartnerCategory {
  OFICINA             = 'OFICINA',
  LAVA_RAPIDO         = 'LAVA_RAPIDO',
  SEGURADORA          = 'SEGURADORA',
  RASTREADOR          = 'RASTREADOR',
  PECAS_AUTOMOTIVAS   = 'PECAS_AUTOMOTIVAS',
  BENEFICIOS_MOTORISTA = 'BENEFICIOS_MOTORISTA',
  CONVENIO            = 'CONVENIO',
  SEGUROS             = 'SEGUROS',
  EDUCACAO            = 'EDUCACAO',
  BENEFICIOS          = 'BENEFICIOS',
  GERAL               = 'GERAL',
  OUTRO               = 'OUTRO',
}

export type BeneficioOferecido = 'DESCONTO' | 'CASHBACK' | 'CONVENIO' | 'FIDELIDADE' | 'EXCLUSIVO';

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

  @Column({ nullable: true })
  cnpj: string;

  @Column({ name: 'razao_social', nullable: true })
  razaoSocial: string;

  @Column({ name: 'inscricao_estadual', nullable: true })
  inscricaoEstadual: string;

  @Column({ nullable: true })
  responsavel: string;

  @Column({ nullable: true })
  ddd: string;

  @Column({ nullable: true })
  whatsapp: string;

  @Column({ nullable: true })
  cep: string;

  @Column({ nullable: true })
  endereco: string;

  @Column({ nullable: true })
  numero: string;

  @Column({ nullable: true })
  complemento: string;

  @Column({ nullable: true })
  bairro: string;

  @Column({ nullable: true })
  cidade: string;

  @Column({ nullable: true })
  estado: string;

  @Column({ type: 'jsonb', nullable: true })
  beneficios: BeneficioOferecido[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
