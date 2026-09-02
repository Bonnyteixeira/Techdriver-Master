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
  // GATE 9 — base histórica do cálculo (valor do pedido na hora) + rastreio do pagamento.
  @Column({ name: 'base_calculo', type: 'decimal', precision: 10, scale: 2, nullable: true }) baseCalculo: number | null;
  @Column({ type: 'enum', enum: MarketplaceCommissionStatus, default: MarketplaceCommissionStatus.PENDENTE }) status: MarketplaceCommissionStatus;
  @Column({ name: 'pago_em', type: 'timestamp', nullable: true }) pagoEm: Date | null;
  @Column({ name: 'controladoria_lancamento_id', type: 'uuid', nullable: true }) controladoriaLancamentoId: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
