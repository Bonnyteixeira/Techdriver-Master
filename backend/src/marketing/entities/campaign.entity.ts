import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum CampaignType {
  AQUISICAO = 'AQUISICAO', RETENCAO = 'RETENCAO', REATIVACAO = 'REATIVACAO',
  SAZONAL = 'SAZONAL', INSTITUCIONAL = 'INSTITUCIONAL', MOTORISTAS = 'MOTORISTAS', PASSAGEIROS = 'PASSAGEIROS',
}
export enum CampaignAudience {
  TODOS = 'TODOS', NOVOS_USUARIOS = 'NOVOS_USUARIOS', USUARIOS_INATIVOS = 'USUARIOS_INATIVOS',
  PASSAGEIROS = 'PASSAGEIROS', MOTORISTAS = 'MOTORISTAS', CATEGORIA_ESPECIFICA = 'CATEGORIA_ESPECIFICA',
}
export enum CampaignStatus { RASCUNHO = 'RASCUNHO', ATIVA = 'ATIVA', PAUSADA = 'PAUSADA', ENCERRADA = 'ENCERRADA' }

@Entity('marketing_campaigns')
export class MarketingCampaign {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ name: 'codigo_interno', nullable: true }) codigoInterno: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'text', nullable: true }) objetivo: string;
  @Column({ name: 'data_inicial', type: 'date' }) dataInicial: string;
  @Column({ name: 'data_final', type: 'date' }) dataFinal: string;
  @Column({ type: 'enum', enum: CampaignType }) tipo: CampaignType;
  @Column({ type: 'enum', enum: CampaignAudience, default: CampaignAudience.TODOS }) publico: CampaignAudience;
  @Column({ type: 'enum', enum: CampaignStatus, default: CampaignStatus.RASCUNHO }) status: CampaignStatus;
  @Column({ name: 'receita_gerada', type: 'decimal', precision: 12, scale: 2, default: 0 }) receitaGerada: number;
  @Column({ default: 0 }) conversoes: number;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
