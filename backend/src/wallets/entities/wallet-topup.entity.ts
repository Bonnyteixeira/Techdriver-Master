import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum WalletTopupStatus {
  PENDENTE = 'PENDENTE',
  APROVADO = 'APROVADO',
  CANCELADO = 'CANCELADO',
}

// Recarga de saldo da Carteira do passageiro — só Pix por enquanto. Cobrança
// de cartão nunca foi ligada ao gateway em nenhum lugar do sistema
// (PaymentsService.processarCobranca só chama createPix/createBoleto; cartão
// é marcado APROVADO sem nenhuma chamada real à Asaas) — decisão explícita
// do usuário de não construir isso agora, fica documentado como gap
// pré-existente do sistema, não específico da carteira. Confirmação de
// pagamento é sempre via webhook real do gateway (WebhooksService), nunca
// marcada APROVADO na hora da criação — mesmo comportamento que Payment/PIX
// já tem hoje para corridas.
@Entity('wallet_topups')
export class WalletTopup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @Column({ name: 'passenger_id' })
  passengerId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @Column({ type: 'enum', enum: WalletTopupStatus, default: WalletTopupStatus.PENDENTE })
  status: WalletTopupStatus;

  @Column({ name: 'tenant_payment_provider_id', nullable: true })
  tenantPaymentProviderId: string | null;

  @Column({ name: 'external_id', nullable: true })
  externalId: string | null;

  @Column({ name: 'pix_qr_code', type: 'text', nullable: true })
  pixQrCode: string | null;

  @Column({ name: 'pix_payload', type: 'text', nullable: true })
  pixPayload: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
