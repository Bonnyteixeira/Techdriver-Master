import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { TicketCategory } from './support-ticket.entity';

// Gate Final Enterprise (2026-09) — migração de localStorage pra backend real.
// tenantId nulo = configuração padrão de rede definida pela Matriz; franquia
// sempre grava a própria linha (tenantId concreto), que tem prioridade sobre
// a global na hora de resolver o SLA efetivo de uma categoria (ver
// SupportOpsService.resolveSlaEfetivo).
@Entity('support_sla_configs')
export class SupportSlaConfig {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column({ type: 'enum', enum: TicketCategory }) categoria: TicketCategory;
  @Column({ name: 'tempo_resposta_horas', type: 'int' }) tempoRespostaHoras: number;
  @Column({ name: 'tempo_resolucao_horas', type: 'int' }) tempoResolucaoHoras: number;
  @Column({ default: true }) ativo: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
