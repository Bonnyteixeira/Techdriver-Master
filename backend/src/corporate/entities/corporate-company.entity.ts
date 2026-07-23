import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum CorporateCompanyStatus {
  ATIVA = 'ATIVA',
  INATIVA = 'INATIVA',
}

export enum CorporatePaymentMethod {
  BOLETO = 'BOLETO',
  PIX = 'PIX',
  CARTAO_CREDITO = 'CARTAO_CREDITO',
  TRANSFERENCIA = 'TRANSFERENCIA',
}

// Empresa conveniada (mobilidade corporativa B2B) — módulo Corporativo/Multi-Empresa.
@Entity('corporate_companies')
export class CorporateCompany {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'razao_social' })
  razaoSocial: string;

  @Column({ name: 'nome_fantasia' })
  nomeFantasia: string;

  @Column()
  cnpj: string;

  @Column({ name: 'inscricao_estadual', nullable: true })
  inscricaoEstadual: string;

  @Column({ name: 'inscricao_municipal', nullable: true })
  inscricaoMunicipal: string;

  @Column({ nullable: true })
  responsavel: string;

  @Column({ nullable: true })
  cargo: string;

  @Column({ nullable: true })
  ddd: string;

  @Column({ nullable: true })
  telefone: string;

  @Column({ nullable: true })
  whatsapp: string;

  @Column({ nullable: true })
  email: string;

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

  @Column({ name: 'limite_credito', type: 'decimal', precision: 12, scale: 2, default: 0 })
  limiteCredito: number;

  @Column({ name: 'forma_pagamento', type: 'enum', enum: CorporatePaymentMethod, default: CorporatePaymentMethod.BOLETO })
  formaPagamento: CorporatePaymentMethod;

  @Column({ name: 'dia_fechamento', type: 'smallint', default: 1 })
  diaFechamento: number;

  @Column({ name: 'dia_vencimento', type: 'smallint', default: 10 })
  diaVencimento: number;

  @Column({ type: 'enum', enum: CorporateCompanyStatus, default: CorporateCompanyStatus.ATIVA })
  status: CorporateCompanyStatus;

  @Column({ name: 'portal_ativo', default: false })
  portalAtivo: boolean;

  @Column({ name: 'portal_email', nullable: true })
  portalEmail: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
