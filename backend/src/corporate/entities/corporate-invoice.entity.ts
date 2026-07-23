import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CorporateInvoiceClosing {
  MENSAL = 'MENSAL',
  QUINZENAL = 'QUINZENAL',
  SEMANAL = 'SEMANAL',
}

export enum CorporateInvoiceStatus {
  ABERTA = 'ABERTA',
  EMITIDA = 'EMITIDA',
  PAGA = 'PAGA',
  ATRASADA = 'ATRASADA',
  CANCELADA = 'CANCELADA',
}

@Entity('corporate_invoices')
export class CorporateInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'empresa_id' })
  empresaId: string;

  @Column({ unique: true })
  numero: string;

  @Column({ name: 'periodo_inicio', type: 'date' })
  periodoInicio: string;

  @Column({ name: 'periodo_fim', type: 'date' })
  periodoFim: string;

  @Column({ name: 'tipo_fechamento', type: 'enum', enum: CorporateInvoiceClosing, default: CorporateInvoiceClosing.MENSAL })
  tipoFechamento: CorporateInvoiceClosing;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  valor: number;

  @Column({ type: 'enum', enum: CorporateInvoiceStatus, default: CorporateInvoiceStatus.ABERTA })
  status: CorporateInvoiceStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
