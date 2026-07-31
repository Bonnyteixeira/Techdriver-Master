import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum PaymentMethod {
  CARTAO_CREDITO = 'CARTAO_CREDITO',
  CARTAO_DEBITO = 'CARTAO_DEBITO',
  PIX = 'PIX',
  DINHEIRO = 'DINHEIRO',
  CARTEIRA = 'CARTEIRA',
  BOLETO = 'BOLETO',
}

export enum PaymentStatus {
  PENDENTE = 'PENDENTE',
  PROCESSANDO = 'PROCESSANDO',
  APROVADO = 'APROVADO',
  RECUSADO = 'RECUSADO',
  ESTORNADO = 'ESTORNADO',
  CANCELADO = 'CANCELADO',
}

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // P7 (hardening — certificação nacional): sem unicidade real no banco,
  // duas requisições POST /payments concorrentes para a mesma corrida
  // passavam ambas pela checagem em código (`findOne({rideId}) → null`)
  // antes de qualquer uma commitar, criando dois Payments com referenceId
  // (payment.id) distintos — o índice único de idempotência do settlement
  // (wallet_transactions) é por referenceId, então não pega esse caso: a
  // franquia e o motorista eram creditados em dobro por uma única corrida.
  // Achado real por teste de concorrência HTTP contra Postgres real.
  @Column({ name: 'ride_id', unique: true })
  rideId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passenger_id' })
  passengerId: string;

  @Column({ name: 'driver_id', nullable: true })
  driverId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ name: 'driver_amount', type: 'decimal', precision: 10, scale: 2, default: 0 })
  driverAmount: number;

  @Column({ name: 'platform_fee', type: 'decimal', precision: 10, scale: 2, default: 0 })
  platformFee: number;

  @Column({ type: 'enum', enum: PaymentMethod })
  method: PaymentMethod;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDENTE })
  status: PaymentStatus;

  @Column({ name: 'external_id', nullable: true })
  externalId: string;

  @Column({ name: 'asaas_payment_id', nullable: true })
  asaasPaymentId: string;

  @Column({ name: 'asaas_customer_id', nullable: true })
  asaasCustomerId: string;

  @Column({ name: 'pix_payload', type: 'text', nullable: true })
  pixPayload: string;

  @Column({ name: 'pix_qr_code', type: 'text', nullable: true })
  pixQrCode: string;

  @Column({ name: 'refund_reason', nullable: true })
  refundReason: string;

  // Preenchidos só quando method = BOLETO (billingType real do Asaas, RN:
  // status só vira APROVADO via webhook quando o cliente efetivamente paga —
  // diferente de PIX/cartão, que aqui ficam aprovados na hora).
  @Column({ name: 'boleto_url', nullable: true })
  boletoUrl: string | null;

  @Column({ name: 'boleto_linha_digitavel', nullable: true })
  boletoLinhaDigitavel: string | null;

  @Column({ name: 'boleto_vencimento', type: 'date', nullable: true })
  boletoVencimento: Date | null;

  // Qual gateway (Asaas/Mercado Pago/...) do tenant processou esta cobrança —
  // resolvido pelo PaymentRouterService, necessário pro webhook validar com o
  // segredo certo (cada tenant_payment_provider tem seu próprio webhookSecret).
  @Column({ name: 'tenant_payment_provider_id', nullable: true })
  tenantPaymentProviderId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
