import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CalendarEventType {
  BLACK_FRIDAY = 'BLACK_FRIDAY', NATAL = 'NATAL', ANO_NOVO = 'ANO_NOVO', DIA_DAS_MAES = 'DIA_DAS_MAES',
  DIA_DOS_PAIS = 'DIA_DOS_PAIS', ANIVERSARIO_CIDADE = 'ANIVERSARIO_CIDADE', CAMPANHA_FRANQUIA = 'CAMPANHA_FRANQUIA', OUTRO = 'OUTRO',
}
export enum CalendarEventStatus { PLANEJADO = 'PLANEJADO', ATIVO = 'ATIVO', ENCERRADO = 'ENCERRADO' }

@Entity('marketing_calendar_events')
export class MarketingCalendarEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() titulo: string;
  @Column({ type: 'enum', enum: CalendarEventType }) tipo: CalendarEventType;
  @Column({ type: 'date' }) data: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'enum', enum: CalendarEventStatus, default: CalendarEventStatus.PLANEJADO }) status: CalendarEventStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
