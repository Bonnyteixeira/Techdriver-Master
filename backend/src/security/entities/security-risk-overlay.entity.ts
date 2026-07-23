import { Entity, Column, PrimaryGeneratedColumn, UpdateDateColumn, Unique } from 'typeorm';

export enum RiskTarget {
  MOTORISTA = 'MOTORISTA',
  PASSAGEIRO = 'PASSAGEIRO',
  VEICULO = 'VEICULO',
}

// Monitoramento de risco (overlay) — guarda só o que não existe nos
// cadastros reais de motoristas/passageiros/veículos: sinalização manual de
// "está sendo monitorado" + observações. Contadores (reclamações,
// cancelamentos, ocorrências, fraudes, bloqueios) são derivados cruzando com
// SecurityOccurrence/SecurityFraud/SecurityBlock pelo alvoId, não guardados aqui.
@Entity('security_risk_overlays')
@Unique(['tenantId', 'alvoTipo', 'alvoId'])
export class SecurityRiskOverlay {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'alvo_tipo', type: 'enum', enum: RiskTarget }) alvoTipo: RiskTarget;
  @Column({ name: 'alvo_id' }) alvoId: string;
  @Column({ default: false }) monitorando: boolean;
  @Column({ type: 'text', nullable: true }) observacoes: string;
  @UpdateDateColumn({ name: 'atualizado_em' }) atualizadoEm: Date;
}
