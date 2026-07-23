import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CorporateRequestType {
  INDIVIDUAL = 'INDIVIDUAL',
  TERCEIROS = 'TERCEIROS',
  AGENDAMENTO = 'AGENDAMENTO',
  RECORRENTE = 'RECORRENTE',
}

export enum CorporateRequestStatus {
  PENDENTE = 'PENDENTE',
  APROVADA = 'APROVADA',
  REJEITADA = 'REJEITADA',
  CONVERTIDA = 'CONVERTIDA',
}

@Entity('corporate_ride_requests')
export class CorporateRideRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'empresa_id' })
  empresaId: string;

  @Column({ name: 'funcionario_id' })
  funcionarioId: string;

  @Column({ type: 'enum', enum: CorporateRequestType })
  tipo: CorporateRequestType;

  @Column()
  origem: string;

  @Column()
  destino: string;

  @Column({ name: 'data_hora', type: 'timestamp' })
  dataHora: Date;

  @Column({ name: 'para_terceiro_nome', nullable: true })
  paraTerceiroNome: string;

  @Column({ name: 'dias_recorrencia', type: 'jsonb', default: [] })
  diasRecorrencia: number[];

  @Column({ type: 'enum', enum: CorporateRequestStatus, default: CorporateRequestStatus.PENDENTE })
  status: CorporateRequestStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
