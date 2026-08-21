import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum TicketCategory {
  OPERACIONAL = 'OPERACIONAL',
  FINANCEIRO = 'FINANCEIRO',
  TECNICO = 'TECNICO',
  JURIDICO = 'JURIDICO',
  MARKETING = 'MARKETING',
  OUTRO = 'OUTRO',
}

export enum TicketPriority {
  BAIXA = 'BAIXA',
  MEDIA = 'MEDIA',
  ALTA = 'ALTA',
  URGENTE = 'URGENTE',
  CRITICA = 'CRITICA',
}

export enum TicketStatus {
  ABERTO = 'ABERTO',
  EM_ATENDIMENTO = 'EM_ATENDIMENTO',
  AGUARDANDO_CLIENTE = 'AGUARDANDO_CLIENTE',
  RESOLVIDO = 'RESOLVIDO',
  FECHADO = 'FECHADO',
}

export enum TicketTipo {
  CHAMADO = 'CHAMADO',
  SOLICITACAO = 'SOLICITACAO',
  INCIDENTE = 'INCIDENTE',
}

export enum IncidentStage {
  ABERTO = 'ABERTO',
  INVESTIGANDO = 'INVESTIGANDO',
  CORRIGINDO = 'CORRIGINDO',
  MONITORANDO = 'MONITORANDO',
  RESOLVIDO = 'RESOLVIDO',
}

export enum RelacionadoTipo {
  MOTORISTA = 'MOTORISTA',
  PASSAGEIRO = 'PASSAGEIRO',
  CORRIDA = 'CORRIDA',
  FRANQUIA = 'FRANQUIA',
  FUNCIONARIO = 'FUNCIONARIO',
  MODULO = 'MODULO',
}

@Entity('support_tickets')
export class SupportTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'opened_by' })
  openedBy: string;

  @Column({ name: 'assigned_to', nullable: true })
  assignedTo: string;

  @Column()
  subject: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: TicketCategory, default: TicketCategory.OPERACIONAL })
  category: TicketCategory;

  @Column({ type: 'enum', enum: TicketPriority, default: TicketPriority.MEDIA })
  priority: TicketPriority;

  @Column({ type: 'enum', enum: TicketStatus, default: TicketStatus.ABERTO })
  status: TicketStatus;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ name: 'sla_deadline', nullable: true })
  slaDeadline: Date;

  @Column({ type: 'enum', enum: TicketTipo, default: TicketTipo.CHAMADO })
  tipo: TicketTipo;

  @Column({ nullable: true })
  protocolo: string;

  @Column({ nullable: true })
  subcategoria: string;

  @Column({ name: 'relacionado_tipo', type: 'enum', enum: RelacionadoTipo, nullable: true })
  relacionadoTipo: RelacionadoTipo | null;

  @Column({ name: 'relacionado_id', nullable: true })
  relacionadoId: string;

  @Column({ name: 'incident_stage', type: 'enum', enum: IncidentStage, nullable: true })
  incidentStage: IncidentStage | null;

  @Column({ name: 'satisfaction_rating', type: 'int', nullable: true })
  satisfactionRating: number | null;

  @Column({ name: 'satisfaction_comment', type: 'text', nullable: true })
  satisfactionComment: string;

  // Anexos da abertura (Fazer uma Reclamação, app motorista) — data URIs,
  // mesmo padrão já usado em help_articles/security_occurrences. Anexos de
  // um complemento posterior usam TicketMessage.attachmentUrl (um por
  // mensagem, já existente) em vez de crescer este array.
  @Column({ type: 'jsonb', default: [] })
  anexos: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
