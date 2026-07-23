import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus } from './marketplace-product.entity';

export enum MarketplaceInsuranceCategory {
  SEGURO_AUTO = 'SEGURO_AUTO', SEGURO_APP = 'SEGURO_APP', SEGURO_VIDA = 'SEGURO_VIDA',
  PROTECAO_VEICULAR = 'PROTECAO_VEICULAR', ASSISTENCIA_24H = 'ASSISTENCIA_24H', SEGURO_EMPRESARIAL = 'SEGURO_EMPRESARIAL',
}

@Entity('marketplace_insurances')
export class MarketplaceInsurance {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ type: 'enum', enum: MarketplaceInsuranceCategory }) categoria: MarketplaceInsuranceCategory;
  @Column() seguradora: string;
  @Column() produto: string;
  @Column({ type: 'text', nullable: true }) cobertura: string;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) valor: number;
  @Column({ name: 'comissao_percentual', type: 'decimal', precision: 5, scale: 2, default: 0 }) comissaoPercentual: number;
  @Column({ type: 'date', nullable: true }) validade: string;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
