import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus } from './marketplace-product.entity';

@Entity('marketplace_benefits')
export class MarketplaceBenefit {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ name: 'parceiro_id', nullable: true }) parceiroId: string;
  @Column({ name: 'parceiro_nome', nullable: true }) parceiroNome: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ name: 'percentual_desconto', type: 'decimal', precision: 5, scale: 2, default: 0 }) percentualDesconto: number;
  @Column({ type: 'jsonb', default: [] }) publico: string[];
  @Column({ type: 'text', nullable: true }) regras: string;
  @Column({ type: 'date', nullable: true }) validade: string;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
