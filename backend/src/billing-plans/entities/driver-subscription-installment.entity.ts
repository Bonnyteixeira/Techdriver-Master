import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { MeioMensalidade } from './driver-subscription.entity';

export enum ParcelaStatus {
  PENDENTE = 'PENDENTE',
  PAGA = 'PAGA',
  ATRASADA = 'ATRASADA',
  CANCELADA = 'CANCELADA',
}

// MEN-08 — uma parcela da mensalidade do motorista. A cobrança (boleto/Pix)
// é um `payments` com referencia_tipo MENSALIDADE e referencia_id = esta
// parcela, gerada pelo Motor de Roteamento (MENSALIDADE/<meio>).
@Entity('driver_subscription_installments')
export class DriverSubscriptionInstallment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'subscription_id' })
  subscriptionId: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ type: 'smallint', default: 1 })
  ciclo: number;

  @Column({ type: 'smallint' })
  numero: number;

  @Column({ name: 'total_parcelas', type: 'smallint' })
  totalParcelas: number;

  @Column({ type: 'varchar', length: 10 })
  meio: MeioMensalidade;

  /** Valor da parcela pelo plano (sem o custo do boleto). */
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  valor: number;

  /** Custo do boleto repassado (gateway → `custo_boleto`), quando `boletoRepasseCustos=true`. */
  @Column({ name: 'custo_boleto', type: 'decimal', precision: 10, scale: 2, default: 0 })
  custoBoleto: number;

  @Column({ type: 'date' })
  vencimento: string;

  @Column({ type: 'varchar', length: 12, default: ParcelaStatus.PENDENTE })
  status: ParcelaStatus;

  @Column({ name: 'payment_id', type: 'uuid', nullable: true })
  paymentId: string | null;

  @Column({ name: 'paid_at', type: 'timestamp', nullable: true })
  paidAt: Date | null;

  /** Último erro ao gerar a cobrança (ex.: nenhum gateway configurado para MENSALIDADE/BOLETO). */
  @Column({ name: 'ultimo_erro', type: 'varchar', length: 500, nullable: true })
  ultimoErro: string | null;

  @Column({ name: 'proxima_tentativa_em', type: 'timestamp', nullable: true })
  proximaTentativaEm: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
