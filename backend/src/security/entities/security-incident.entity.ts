import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum RiskLevel {
  BAIXO = 'BAIXO',
  MEDIO = 'MEDIO',
  ALTO = 'ALTO',
  CRITICO = 'CRITICO',
}

export enum IncidentStage {
  REGISTRO = 'REGISTRO',
  ANALISE = 'ANALISE',
  INVESTIGACAO = 'INVESTIGACAO',
  CONCLUSAO = 'CONCLUSAO',
  ARQUIVAMENTO = 'ARQUIVAMENTO',
}

// Gestão de Incidentes — módulo Segurança/Risco.
@Entity('security_incidents')
export class SecurityIncident {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() titulo: string;
  @Column({ name: 'ocorrencia_id', nullable: true }) ocorrenciaId: string | null;
  @Column({ type: 'enum', enum: RiskLevel }) classificacao: RiskLevel;
  @Column({ type: 'enum', enum: IncidentStage, default: IncidentStage.REGISTRO }) etapa: IncidentStage;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ nullable: true }) responsavel: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
