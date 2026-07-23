import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CorporateContractStatus {
  ATIVO = 'ATIVO',
  SUSPENSO = 'SUSPENSO',
  ENCERRADO = 'ENCERRADO',
  VENCIDO = 'VENCIDO',
}

@Entity('corporate_contracts')
export class CorporateContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'empresa_id' })
  empresaId: string;

  @Column()
  numero: string;

  @Column({ name: 'data_inicial', type: 'date' })
  dataInicial: string;

  @Column({ name: 'data_final', type: 'date' })
  dataFinal: string;

  @Column({ name: 'valor_contratado', type: 'decimal', precision: 12, scale: 2, default: 0 })
  valorContratado: number;

  @Column({ type: 'text', nullable: true })
  observacoes: string;

  @Column({ type: 'jsonb', default: [] })
  arquivos: string[];

  @Column({ type: 'enum', enum: CorporateContractStatus, default: CorporateContractStatus.ATIVO })
  status: CorporateContractStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
