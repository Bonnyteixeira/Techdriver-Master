import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum ReferralType { PASSAGEIRO_PASSAGEIRO = 'PASSAGEIRO_PASSAGEIRO', MOTORISTA_MOTORISTA = 'MOTORISTA_MOTORISTA', FRANQUIA_FRANQUIA = 'FRANQUIA_FRANQUIA' }
export enum ReferralReward { CUPOM = 'CUPOM', CASHBACK = 'CASHBACK', BONUS_FINANCEIRO = 'BONUS_FINANCEIRO' }
export enum ReferralRule { CADASTRO = 'CADASTRO', PRIMEIRA_CORRIDA = 'PRIMEIRA_CORRIDA', QUANTIDADE_CORRIDAS = 'QUANTIDADE_CORRIDAS', PERIODO_MINIMO = 'PERIODO_MINIMO' }

@Entity('marketing_referral_programs')
export class MarketingReferralProgram {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'enum', enum: ReferralType }) tipo: ReferralType;
  @Column({ name: 'recompensa_tipo', type: 'enum', enum: ReferralReward }) recompensaTipo: ReferralReward;
  @Column({ name: 'recompensa_valor', type: 'decimal', precision: 10, scale: 2, default: 0 }) recompensaValor: number;
  @Column({ type: 'enum', enum: ReferralRule }) regra: ReferralRule;
  @Column({ name: 'regra_valor', type: 'int', nullable: true }) regraValor: number | null;
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
