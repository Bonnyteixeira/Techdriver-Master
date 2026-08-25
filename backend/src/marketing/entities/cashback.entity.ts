import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum MarketingValueType { PERCENTUAL = 'PERCENTUAL', VALOR_FIXO = 'VALOR_FIXO' }

@Entity('marketing_cashbacks')
export class MarketingCashback {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'enum', enum: MarketingValueType }) tipo: MarketingValueType;
  @Column({ type: 'decimal', precision: 10, scale: 2 }) valor: number;
  @Column({ name: 'valor_maximo', type: 'decimal', precision: 10, scale: 2, nullable: true }) valorMaximo: number | null;
  @Column({ name: 'quantidade_maxima', type: 'int', nullable: true }) quantidadeMaxima: number | null;
  @Column({ name: 'valido_de', type: 'date' }) validoDe: string;
  @Column({ name: 'valido_ate', type: 'date' }) validoAte: string;
  @Column({ name: 'valor_gerado', type: 'decimal', precision: 12, scale: 2, default: 0 }) valorGerado: number;
  @Column({ name: 'valor_utilizado', type: 'decimal', precision: 12, scale: 2, default: 0 }) valorUtilizado: number;
  // Cap global da campanha (quantidadeMaxima acima) — incrementado a cada
  // crédito real feito por MarketingService.aplicarCashbackSeElegivel (ver
  // migration AddCashbackWalletSupport1700000098000).
  @Column({ name: 'vezes_utilizado', type: 'int', default: 0 }) vezesUtilizado: number;
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
