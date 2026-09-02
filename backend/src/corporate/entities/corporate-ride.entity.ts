import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CorporateRideStatus {
  SOLICITADA = 'SOLICITADA',
  EM_ANDAMENTO = 'EM_ANDAMENTO',
  CONCLUIDA = 'CONCLUIDA',
  CANCELADA = 'CANCELADA',
}

@Entity('corporate_rides')
export class CorporateRide {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'empresa_id' })
  empresaId: string;

  @Column({ name: 'funcionario_id' })
  funcionarioId: string;

  @Column({ type: 'timestamp' })
  data: Date;

  @Column()
  origem: string;

  @Column()
  destino: string;

  @Column({ nullable: true })
  categoria: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  valor: number;

  @Column({ name: 'centro_custo_id', nullable: true })
  centroCustoId: string | null;

  // GATE 8 — vínculo com a fatura (setado ao faturar; null = ainda não faturada)
  // e com a solicitação de origem (quando a corrida nasce de uma conversão).
  @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
  invoiceId: string | null;

  @Column({ name: 'request_id', type: 'uuid', nullable: true })
  requestId: string | null;

  @Column({ type: 'enum', enum: CorporateRideStatus, default: CorporateRideStatus.SOLICITADA })
  status: CorporateRideStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
