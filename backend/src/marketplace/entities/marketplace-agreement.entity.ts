import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus } from './marketplace-product.entity';

export enum MarketplaceAgreementType {
  EMPRESA = 'EMPRESA', UNIVERSIDADE = 'UNIVERSIDADE', ESCOLA = 'ESCOLA', HOSPITAL = 'HOSPITAL',
  HOTEL = 'HOTEL', EVENTO = 'EVENTO', CLUBE = 'CLUBE', ASSOCIACAO = 'ASSOCIACAO',
}

// "Convênios" na tela — nome da entidade evita colisão com marketplace_partners.
@Entity('marketplace_agreements')
export class MarketplaceAgreement {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ type: 'enum', enum: MarketplaceAgreementType }) tipo: MarketplaceAgreementType;
  @Column() nome: string;
  @Column({ nullable: true }) cnpj: string;
  @Column({ nullable: true }) responsavel: string;
  @Column({ nullable: true }) telefone: string;
  @Column({ nullable: true }) email: string;
  @Column({ name: 'condicoes_comerciais', type: 'text', nullable: true }) condicoesComerciais: string;
  @Column({ type: 'date', nullable: true }) validade: string;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
