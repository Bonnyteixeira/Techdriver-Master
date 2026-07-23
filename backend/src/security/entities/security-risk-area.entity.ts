import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { RiskLevel } from './security-incident.entity';

export interface RiskAreaActions {
  avisarMotorista: boolean;
  avisarPassageiro: boolean;
  exigirPin: boolean;
  exigirCodigoEmbarque: boolean;
  exigirConfirmacaoExtra: boolean;
  bloquearCorridas: boolean;
  monitorarAutomaticamente: boolean;
}

const ACOES_PADRAO: RiskAreaActions = {
  avisarMotorista: true, avisarPassageiro: true, exigirPin: false, exigirCodigoEmbarque: false,
  exigirConfirmacaoExtra: false, bloquearCorridas: false, monitorarAutomaticamente: true,
};

// Áreas de Risco — módulo Segurança/Risco.
@Entity('security_risk_areas')
export class SecurityRiskArea {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ nullable: true }) cidade: string;
  @Column({ nullable: true }) estado: string;
  @Column({ nullable: true }) bairro: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'enum', enum: RiskLevel }) nivel: RiskLevel;
  @Column({ name: 'centro_lat', type: 'decimal', precision: 10, scale: 6 }) centroLat: number;
  @Column({ name: 'centro_lng', type: 'decimal', precision: 10, scale: 6 }) centroLng: number;
  @Column({ name: 'raio_metros', type: 'int' }) raioMetros: number;
  @Column({ type: 'jsonb', default: () => `'${JSON.stringify(ACOES_PADRAO)}'` }) acoes: RiskAreaActions;
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
