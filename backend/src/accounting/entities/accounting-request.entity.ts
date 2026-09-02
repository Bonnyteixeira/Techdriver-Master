import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// GATE 7.2 — Solicitações: o contador pede um documento/informação à franquia.
// Fluxo: OPEN → IN_PROGRESS → WAITING_FRANCHISE → ANSWERED → COMPLETED
// (CANCELLED a qualquer momento antes de COMPLETED). Sempre tenant-scoped e
// office-scoped: uma solicitação pertence a (tenant_id, accounting_firm_id).
export enum AccountingRequestStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  WAITING_FRANCHISE = 'WAITING_FRANCHISE',
  ANSWERED = 'ANSWERED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum AccountingRequestPriority {
  BAIXA = 'BAIXA',
  NORMAL = 'NORMAL',
  ALTA = 'ALTA',
  URGENTE = 'URGENTE',
}

@Entity('accounting_requests')
export class AccountingRequest {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ name: 'accounting_firm_id', type: 'uuid' }) accountingFirmId: string;
  @Column({ name: 'accounting_user_id', type: 'uuid' }) accountingUserId: string;

  @Column() assunto: string;
  @Column({ type: 'text' }) descricao: string;
  // competência solicitada (AAAA-MM) — opcional
  @Column({ name: 'periodo', nullable: true }) periodo: string | null;
  @Column({ type: 'enum', enum: AccountingRequestPriority, default: AccountingRequestPriority.NORMAL })
  prioridade: AccountingRequestPriority;
  @Column({ type: 'enum', enum: AccountingRequestStatus, default: AccountingRequestStatus.OPEN })
  status: AccountingRequestStatus;

  @Column({ name: 'respondido_por_user_id', type: 'uuid', nullable: true }) respondidoPorUserId: string | null;
  @Column({ name: 'respondido_em', type: 'timestamp', nullable: true }) respondidoEm: Date | null;
  @Column({ name: 'concluido_em', type: 'timestamp', nullable: true }) concluidoEm: Date | null;

  // histórico append-only: [{ em, autorTipo:'CONTADOR'|'FRANQUIA', autorId, texto, statusApos }]
  @Column({ type: 'jsonb', default: () => "'[]'" })
  historico: Array<{ em: string; autorTipo: string; autorId: string | null; texto: string; statusApos: string }>;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @UpdateDateColumn({ name: 'updated_at' }) atualizadoEm: Date;
}
