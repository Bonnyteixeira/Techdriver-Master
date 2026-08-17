import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Funil de indicação entre motoristas (Centro de Indicações, app mobile).
// CADASTRADO — indicado se cadastrou com o código; EM_ANALISE — cadastro
// aprovado (ATIVO), aguardando a regra do programa (ex.: quantidade de
// corridas); APROVADO — regra cumprida, recompensa calculada; BONIFICADO —
// recompensa já creditada na Carteira do indicador (BR-REF-008/009).
// REJEITADO cobre indicado reprovado no cadastro ou removido/bloqueado antes
// de cumprir a regra.
export enum DriverReferralStatus {
  CADASTRADO = 'CADASTRADO',
  EM_ANALISE = 'EM_ANALISE',
  APROVADO = 'APROVADO',
  BONIFICADO = 'BONIFICADO',
  REJEITADO = 'REJEITADO',
}

export enum DriverReferralRewardStatus {
  PENDENTE = 'PENDENTE',
  DISPONIVEL = 'DISPONIVEL',
  RECEBIDO = 'RECEBIDO',
}

@Entity('driver_referrals')
export class DriverReferral {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'referrer_motorista_id' })
  referrerMotoristaId: string;

  // Unique — BR-REF-004: uma indicação só pode ser contabilizada uma vez (um
  // motorista indicado nunca gera uma segunda linha, mesmo se reenviado com
  // outro código).
  @Column({ name: 'referred_motorista_id', unique: true })
  referredMotoristaId: string;

  @Column({ name: 'code_used' })
  codeUsed: string;

  @Column({ type: 'varchar', default: DriverReferralStatus.CADASTRADO })
  status: DriverReferralStatus;

  // Recompensa sempre copiada do MarketingReferralProgram vigente no momento
  // da aprovação (BR-REF-005/006/007) — nunca definida pelo app.
  @Column({ name: 'reward_type', nullable: true })
  rewardType: string | null;

  @Column({ name: 'reward_amount', type: 'decimal', precision: 10, scale: 2, nullable: true })
  rewardAmount: number | null;

  @Column({ name: 'reward_status', type: 'varchar', nullable: true, default: DriverReferralRewardStatus.PENDENTE })
  rewardStatus: DriverReferralRewardStatus | null;

  // WalletTransaction gerada ao creditar a recompensa (BR-REF-009) — auditável
  // (BR-REF-010) via join com wallet_transactions.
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
