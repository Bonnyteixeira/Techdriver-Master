import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Funil de indicação entre passageiros (Centro de Indicações, app mobile) —
// espelha driver-referral.entity.ts 1:1, só troca o ator. Passageiro.referralCode/
// referredBy (passenger-registration.service.ts) já existiam como campo
// informativo simples; esta tabela é quem passa a rastrear status/recompensa
// de verdade, igual o motorista sempre teve via DriverReferral.
export enum PassengerReferralStatus {
  CADASTRADO = 'CADASTRADO',
  EM_ANALISE = 'EM_ANALISE',
  APROVADO = 'APROVADO',
  BONIFICADO = 'BONIFICADO',
  REJEITADO = 'REJEITADO',
}

export enum PassengerReferralRewardStatus {
  PENDENTE = 'PENDENTE',
  DISPONIVEL = 'DISPONIVEL',
  RECEBIDO = 'RECEBIDO',
}

@Entity('passenger_referrals')
export class PassengerReferral {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'referrer_passageiro_id' })
  referrerPassageiroId: string;

  // Unique — mesma regra do lado motorista: um passageiro indicado nunca gera
  // uma segunda linha, mesmo se reenviado com outro código.
  @Column({ name: 'referred_passageiro_id', unique: true })
  referredPassageiroId: string;

  @Column({ name: 'code_used' })
  codeUsed: string;

  @Column({ type: 'varchar', default: PassengerReferralStatus.CADASTRADO })
  status: PassengerReferralStatus;

  @Column({ name: 'reward_type', nullable: true })
  rewardType: string | null;

  @Column({ name: 'reward_amount', type: 'decimal', precision: 10, scale: 2, nullable: true })
  rewardAmount: number | null;

  @Column({ name: 'reward_status', type: 'varchar', nullable: true, default: PassengerReferralRewardStatus.PENDENTE })
  rewardStatus: PassengerReferralRewardStatus | null;

  @Column({ name: 'wallet_transaction_id', nullable: true })
  walletTransactionId: string | null;

  @Column({ name: 'approved_at', type: 'timestamp', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'paid_at', type: 'timestamp', nullable: true })
  paidAt: Date | null;

  @Column({ nullable: true })
  observacoes: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
