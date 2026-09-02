import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum MarketplaceOrderStatus { PENDENTE = 'PENDENTE', PAGO = 'PAGO', PROCESSANDO = 'PROCESSANDO', CONCLUIDO = 'CONCLUIDO', CANCELADO = 'CANCELADO' }
export enum MarketplaceOrderItemType { PRODUTO = 'PRODUTO', SERVICO = 'SERVICO' }
export enum MarketplaceOrderPaymentMethod { PIX = 'PIX', CARTAO_CREDITO = 'CARTAO_CREDITO', CARTAO_DEBITO = 'CARTAO_DEBITO', SALDO_CARTEIRA = 'SALDO_CARTEIRA', BOLETO = 'BOLETO' }

@Entity('marketplace_orders')
export class MarketplaceOrder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ unique: true }) numero: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'cliente_nome' }) clienteNome: string;
  @Column({ name: 'tipo_item', type: 'enum', enum: MarketplaceOrderItemType }) tipoItem: MarketplaceOrderItemType;
  @Column({ name: 'item_id' }) itemId: string;
  @Column({ name: 'item_nome' }) itemNome: string;
  // GATE 9 — snapshot financeiro: subtotal (preço do item na hora), desconto
  // (da oferta aplicada) e valor final. Nada disso vem do cliente.
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) subtotal: number;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) desconto: number;
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 }) valor: number;
  @Column({ name: 'comissao_percentual', type: 'decimal', precision: 5, scale: 2, default: 0 }) comissaoPercentual: number;
  @Column({ name: 'parceiro_id', nullable: true }) parceiroId: string | null;
  @Column({ name: 'parceiro_nome', nullable: true }) parceiroNome: string | null;
  @Column({ name: 'oferta_id', type: 'uuid', nullable: true }) ofertaId: string | null;
  @Column({ name: 'forma_pagamento', type: 'enum', enum: MarketplaceOrderPaymentMethod }) formaPagamento: MarketplaceOrderPaymentMethod;
  @Column({ type: 'enum', enum: MarketplaceOrderStatus, default: MarketplaceOrderStatus.PENDENTE }) status: MarketplaceOrderStatus;
  @Column({ name: 'pago_em', type: 'timestamp', nullable: true }) pagoEm: Date | null;
  @Column({ name: 'cancelado_em', type: 'timestamp', nullable: true }) canceladoEm: Date | null;
  @Column({ name: 'controladoria_lancamento_id', type: 'uuid', nullable: true }) controladoriaLancamentoId: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
