import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum AiAnalysisType {
  FRAUD_RISK      = 'FRAUD_RISK',
  DYNAMIC_PRICING = 'DYNAMIC_PRICING',
}

export enum RiskLevel {
  LOW    = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH   = 'HIGH',
}

@Entity('ai_logs')
export class AiLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'analysis_type', type: 'enum', enum: AiAnalysisType })
  analysisType: AiAnalysisType;

  @Column({ name: 'entity_type', nullable: true })
  entityType: string;

  @Column({ name: 'entity_id', nullable: true })
  entityId: string;

  // Resultado completo da análise (RN-IA-002: auditável)
  @Column({ type: 'json' })
  result: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
