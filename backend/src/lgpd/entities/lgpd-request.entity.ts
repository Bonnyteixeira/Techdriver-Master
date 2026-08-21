import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum LgpdRequestType {
  CONFIRMACAO = 'CONFIRMACAO',
  ACESSO = 'ACESSO',
  CORRECAO = 'CORRECAO',
  PORTABILIDADE = 'PORTABILIDADE',
  REVOGACAO = 'REVOGACAO',
  EXCLUSAO = 'EXCLUSAO',
  INFORMACOES = 'INFORMACOES',
}

export enum LgpdRequestStatus {
  PENDENTE = 'PENDENTE',
  EM_ANDAMENTO = 'EM_ANDAMENTO',
  CONCLUIDO = 'CONCLUIDO',
  RECUSADO = 'RECUSADO',
}

@Entity('lgpd_requests')
export class LgpdRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'request_type', type: 'enum', enum: LgpdRequestType })
  requestType: LgpdRequestType;

  @Column({ type: 'enum', enum: LgpdRequestStatus, default: LgpdRequestStatus.PENDENTE })
  status: LgpdRequestStatus;

  @Column({ nullable: true })
  description: string;

  // Só preenchido pra solicitações self-service (app mobile — hoje só
  // EXCLUSAO/"Excluir Conta"). Formato EXC-ANO-00001, mesmo esquema de
  // support_tickets.protocolo (support.service.ts) — não existia nenhum
  // protocolo pra requests criadas pelo Painel Master antes disto.
  @Column({ nullable: true })
  protocolo: string | null;

  @Column({ name: 'response_notes', nullable: true })
  responseNotes: string;

  @Column({ name: 'responded_at', type: 'timestamp', nullable: true })
  respondedAt: Date | null;

  @Column({ nullable: true })
  ip: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
