import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus } from './marketplace-product.entity';

@Entity('marketplace_services')
export class MarketplaceServiceItem {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ nullable: true }) categoria: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) valor: number;
  @Column({ name: 'tempo_medio_minutos', default: 0 }) tempoMedioMinutos: number;
  @Column({ nullable: true }) fornecedor: string;
  @Column({ nullable: true }) contato: string;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
