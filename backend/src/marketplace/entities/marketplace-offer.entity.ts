import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus, MarketplaceDisponibilidade } from './marketplace-product.entity';

export enum MarketplaceOfferTarget { PRODUTO = 'PRODUTO', SERVICO = 'SERVICO' }
export enum MarketplaceOfferDiscountType { PERCENTUAL = 'PERCENTUAL', VALOR_FIXO = 'VALOR_FIXO' }

@Entity('marketplace_offers')
export class MarketplaceOffer {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ name: 'tipo_alvo', type: 'enum', enum: MarketplaceOfferTarget }) tipoAlvo: MarketplaceOfferTarget;
  @Column({ name: 'item_id' }) itemId: string;
  @Column({ name: 'item_nome' }) itemNome: string;
  @Column({ name: 'tipo_desconto', type: 'enum', enum: MarketplaceOfferDiscountType }) tipoDesconto: MarketplaceOfferDiscountType;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) desconto: number;
  @Column({ type: 'date', nullable: true }) validade: string;
  @Column({ type: 'int', nullable: true }) quantidade: number | null;
  @Column({ name: 'quantidade_usada', default: 0 }) quantidadeUsada: number;
  @Column({ type: 'jsonb', default: () => `'{"tipo":"TODA_REDE","valor":""}'` }) disponibilidade: MarketplaceDisponibilidade;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
