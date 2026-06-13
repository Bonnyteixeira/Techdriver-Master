import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum ContractType {
  FRANQUIA = 'FRANQUIA',
  WHITE_LABEL = 'WHITE_LABEL',
  PARCERIA = 'PARCERIA',
}

export enum ContractStatus {
  RASCUNHO = 'RASCUNHO',
  PENDENTE_ASSINATURA = 'PENDENTE_ASSINATURA',
  ATIVO = 'ATIVO',
  VENCIDO = 'VENCIDO',
  CANCELADO = 'CANCELADO',
  RENOVADO = 'RENOVADO',
}

@Entity('contracts')
export class Contract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'contract_type', type: 'enum', enum: ContractType })
  contractType: ContractType;

  @Column({ name: 'party_name' })
  partyName: string;

  @Column({ name: 'party_document', nullable: true })
  partyDocument: string;

  @Column({ name: 'party_email', nullable: true })
  partyEmail: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'file_url', nullable: true })
  fileUrl: string;

  @Column({ name: 'signed_at', nullable: true })
  signedAt: Date;

  @Column({ name: 'starts_at', nullable: true })
  startsAt: Date;

  @Column({ name: 'expires_at', nullable: true })
  expiresAt: Date;

  @Column({ name: 'monthly_value', type: 'decimal', precision: 12, scale: 2, nullable: true })
  monthlyValue: number;

  @Column({ name: 'royalty_percent', type: 'decimal', precision: 5, scale: 2, nullable: true })
  royaltyPercent: number;

  @Column({ type: 'enum', enum: ContractStatus, default: ContractStatus.RASCUNHO })
  status: ContractStatus;

  @Column({ name: 'created_by', nullable: true })
  createdBy: string;

  @Column({ name: 'version', default: 1 })
  version: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
