import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Funil de indicação Franquia→Franquia (Painel Master, "Indique e Ganhe" tipo
// FRANQUIA_FRANQUIA) — mesmo funil de DriverReferral/PassengerReferral, só
// trocando o ator por Tenant. CADASTRADO — a franquia indicada foi criada com
// o código (ainda PENDENTE, sem operação real); APROVADO/BONIFICADO — a
// franquia indicada atingiu ATIVO (homologação operacional real, não só
// cadastro) e a recompensa foi creditada na Carteira (ownerType=TENANT) da
// franquia indicadora. REJEITADO cobre a indicada sendo suspensa/bloqueada/
// encerrada antes de ativar.
export enum TenantReferralStatus {
  CADASTRADO = 'CADASTRADO',
  BONIFICADO = 'BONIFICADO',
  REJEITADO = 'REJEITADO',
}

@Entity('tenant_referrals')
export class TenantReferral {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'referrer_tenant_id' }) referrerTenantId: string;
  @Column({ name: 'referred_tenant_id', unique: true }) referredTenantId: string;
  @Column({ name: 'code_used' }) codeUsed: string;
  @Column({ type: 'varchar', default: TenantReferralStatus.CADASTRADO }) status: TenantReferralStatus;
  @Column({ name: 'reward_type', nullable: true }) rewardType: string | null;
  @Column({ name: 'reward_amount', type: 'decimal', precision: 10, scale: 2, nullable: true }) rewardAmount: number | null;
  @Column({ name: 'wallet_transaction_id', nullable: true }) walletTransactionId: string | null;
  @Column({ name: 'approved_at', type: 'timestamp', nullable: true }) approvedAt: Date | null;
  @Column({ nullable: true }) observacoes: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
