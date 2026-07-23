import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus } from './marketplace-product.entity';

export enum MarketplaceSubscriptionPeriod { MENSAL = 'MENSAL', TRIMESTRAL = 'TRIMESTRAL', ANUAL = 'ANUAL' }

// Assinatura de um plano/clube do Marketplace — domínio diferente de
// DriverSubscription (billing-plans, mensalidade do motorista à plataforma).
@Entity('marketplace_subscriptions')
export class MarketplaceSubscription {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) valor: number;
  @Column({ type: 'enum', enum: MarketplaceSubscriptionPeriod, default: MarketplaceSubscriptionPeriod.MENSAL }) periodicidade: MarketplaceSubscriptionPeriod;
  @Column({ type: 'jsonb', default: [] }) beneficios: string[];
  @Column({ name: 'assinantes_ativos', default: 0 }) assinantesAtivos: number;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
