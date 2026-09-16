import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Rastro de idempotência do motor real de Bônus para Motoristas (ver
// MarketingService.avaliarBonusMotoristaSeElegivel) — sem isto, reavaliar o
// mesmo motorista contra a mesma campanha em duas corridas finalizadas quase
// juntas pagaria o bônus duas vezes.
@Entity('marketing_driver_bonus_rewards')
export class MarketingDriverBonusReward {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'bonus_id' }) bonusId: string;
  @Column({ name: 'motorista_id' }) motoristaId: string;
  @Column({ name: 'wallet_transaction_id', nullable: true }) walletTransactionId: string | null;
  @Column({ type: 'decimal', precision: 10, scale: 2 }) valor: number;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
