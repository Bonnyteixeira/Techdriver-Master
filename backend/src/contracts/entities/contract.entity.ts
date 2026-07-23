import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Tipo livre (texto), não mais enum: a tela de Contratos de juridico-contratos
// precisa de valores como "Contrato de Funcionário"/"Contrato Personalizado"
// que não fazem sentido como enum fechado. Lista de sugestão mantida no
// frontend (TIPOS_CONTRATO, juridico-mock.service.ts).
export const CONTRACT_TYPES_SUGERIDOS = [
  'Contrato de Franquia', 'White Label', 'Aditivo Contratual', 'Renovação', 'Distrato',
  'Contrato de Funcionário', 'Contrato de Prestador', 'Contrato de Fornecedor',
  'Contrato de Parceria', 'Contrato Personalizado',
] as const;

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

  @Column({ name: 'contract_type', length: 60 })
  contractType: string;

  @Column({ name: 'contratado_nome' })
  contratadoNome: string;

  @Column({ name: 'contratante_nome', nullable: true })
  contratanteNome: string;

  @Column({ name: 'cpf_cnpj', nullable: true })
  cpfCnpj: string;

  @Column({ name: 'telefone', nullable: true })
  telefone: string;

  @Column({ name: 'email', nullable: true })
  email: string;

  @Column()
  title: string;

  @Column({ name: 'numero_contrato', nullable: true })
  numeroContrato: string;

  @Column({ nullable: true })
  categoria: string;

  @Column({ nullable: true })
  responsavel: string;

  @Column({ nullable: true })
  periodicidade: string;

  @Column({ nullable: true })
  vinculacao: string;

  @Column({ name: 'vinculo_nome', nullable: true })
  vinculoNome: string;

  @Column({ name: 'renovacao_automatica', default: false })
  renovacaoAutomatica: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'file_url', nullable: true })
  fileUrl: string;

  @Column({ name: 'arquivo_base64', type: 'text', nullable: true })
  arquivoBase64: string;

  @Column({ name: 'arquivo_nome', nullable: true })
  arquivoNome: string;

  @Column({ name: 'signed_at', nullable: true })
  signedAt: Date;

  @Column({ name: 'starts_at', nullable: true })
  startsAt: Date;

  @Column({ name: 'expires_at', nullable: true })
  expiresAt: Date;

  @Column({ name: 'contract_value', type: 'decimal', precision: 12, scale: 2, nullable: true })
  contractValue: number;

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
