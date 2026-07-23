import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum MarketplaceCommissionStatus { PENDENTE = 'PENDENTE', PAGA = 'PAGA' }

@Entity('marketplace_commissions')
export class MarketplaceCommission {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'parceiro_id', nullable: true }) parceiroId: string | null;
  @Column({ name: 'parceiro_nome' }) parceiroNome: string;
  @Column({ name: 'item_nome' }) itemNome: string;
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 }) percentual: number;
  @Column({ name: 'valor_fixo', type: 'decimal', precision: 10, scale: 2, default: 0 }) valorFixo: number;
  @Column({ name: 'pedido_id', nullable: true }) pedidoId: string | null;
  @Column({ name: 'valor_gerado', type: 'decimal', precision: 10, scale: 2, default: 0 }) valorGerado: number;
  @Column({ type: 'enum', enum: MarketplaceCommissionStatus, default: MarketplaceCommissionStatus.PENDENTE }) status: MarketplaceCommissionStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
