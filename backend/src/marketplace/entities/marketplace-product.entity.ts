import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum MarketplaceItemStatus { ATIVO = 'ATIVO', INATIVO = 'INATIVO' }

// { tipo: 'TODA_REDE'|'FRANQUIA'|'CIDADE', valor: tenantId ou nome da cidade }
export interface MarketplaceDisponibilidade { tipo: string; valor: string }

@Entity('marketplace_products')
export class MarketplaceProduct {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ nullable: true }) sku: string;
  @Column({ nullable: true }) categoria: string;
  @Column({ nullable: true }) subcategoria: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ nullable: true }) fornecedor: string;
  @Column({ nullable: true }) marca: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) preco: number;
  @Column({ name: 'preco_promocional', type: 'decimal', precision: 10, scale: 2, nullable: true }) precoPromocional: number | null;
  @Column({ name: 'comissao_percentual', type: 'decimal', precision: 5, scale: 2, default: 0 }) comissaoPercentual: number;
  @Column({ name: 'valor_custo', type: 'decimal', precision: 10, scale: 2, default: 0 }) valorCusto: number;
  @Column({ default: 0 }) quantidade: number;
  @Column({ name: 'estoque_minimo', default: 0 }) estoqueMinimo: number;
  @Column({ name: 'imagem_principal', nullable: true }) imagemPrincipal: string;
  @Column({ type: 'jsonb', default: [] }) galeria: string[];
  @Column({ type: 'jsonb', default: () => `'{"tipo":"TODA_REDE","valor":""}'` }) disponibilidade: MarketplaceDisponibilidade;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
