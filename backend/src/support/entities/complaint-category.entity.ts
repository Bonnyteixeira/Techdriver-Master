import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { TicketCategory } from './support-ticket.entity';

// Categorias da tela "Fazer uma Reclamação" (app motorista) — nome exibido
// é 100% do Painel Master (BR-COMP-004), mas cada categoria mapeia pra um
// bucket real de TicketCategory (fixo, enum de banco) pra reaproveitar o
// motor de tickets já existente (support_tickets) sem duplicar filtros de
// categoria em Central de Atendimento/SLA/Relatórios.
@Entity('complaint_categories')
export class ComplaintCategory {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ name: 'ticket_category', type: 'enum', enum: TicketCategory, default: TicketCategory.OUTRO })
  ticketCategory: TicketCategory;
  @Column({ default: true }) ativo: boolean;
  @Column({ default: 0 }) ordem: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
