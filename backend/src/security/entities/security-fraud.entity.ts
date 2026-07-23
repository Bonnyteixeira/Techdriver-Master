import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { RiskLevel } from './security-incident.entity';

export enum FraudType {
  DOCUMENTOS_DUPLICADOS = 'DOCUMENTOS_DUPLICADOS',
  CNH_DUPLICADA = 'CNH_DUPLICADA',
  CONTAS_DUPLICADAS = 'CONTAS_DUPLICADAS',
  PIX_SUSPEITO = 'PIX_SUSPEITO',
  CORRIDA_SUSPEITA = 'CORRIDA_SUSPEITA',
  PAGAMENTO_SUSPEITO = 'PAGAMENTO_SUSPEITO',
  CUPOM_INDEVIDO = 'CUPOM_INDEVIDO',
  FRAUDE_OPERACIONAL = 'FRAUDE_OPERACIONAL',
}

export enum FraudStatus {
  ABERTA = 'ABERTA',
  EM_ANALISE = 'EM_ANALISE',
  CONFIRMADA = 'CONFIRMADA',
  DESCARTADA = 'DESCARTADA',
}

export enum FraudTarget {
  MOTORISTA = 'MOTORISTA',
  PASSAGEIRO = 'PASSAGEIRO',
  VEICULO = 'VEICULO',
  OPERACIONAL = 'OPERACIONAL',
}

// Central de Fraudes — módulo Segurança/Risco.
@Entity('security_frauds')
export class SecurityFraud {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ type: 'enum', enum: FraudType }) tipo: FraudType;
  @Column({ name: 'nivel_risco', type: 'enum', enum: RiskLevel }) nivelRisco: RiskLevel;
  @Column({ type: 'enum', enum: FraudStatus, default: FraudStatus.ABERTA }) status: FraudStatus;
  @Column({ name: 'alvo_tipo', type: 'enum', enum: FraudTarget }) alvoTipo: FraudTarget;
  @Column({ name: 'alvo_id', nullable: true }) alvoId: string | null;
  @Column({ name: 'alvo_nome', nullable: true }) alvoNome: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ name: 'detectado_em', type: 'timestamp' }) detectadoEm: Date;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
