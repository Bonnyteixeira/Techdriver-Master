import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum DriverBonusGoalType { META_CORRIDAS = 'META_CORRIDAS', META_FATURAMENTO = 'META_FATURAMENTO', META_HORAS_ONLINE = 'META_HORAS_ONLINE' }

@Entity('marketing_driver_bonuses')
export class MarketingDriverBonus {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ name: 'meta_tipo', type: 'enum', enum: DriverBonusGoalType }) metaTipo: DriverBonusGoalType;
  @Column({ name: 'meta_valor', type: 'decimal', precision: 10, scale: 2 }) metaValor: number;
  @Column({ name: 'recompensa_valor', type: 'decimal', precision: 10, scale: 2 }) recompensaValor: number;
  @Column({ name: 'periodo_inicio', type: 'date' }) periodoInicio: string;
  @Column({ name: 'periodo_fim', type: 'date' }) periodoFim: string;
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
