import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

export enum SubscriptionStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  EXPIRADO = 'EXPIRADO',
  CANCELADO = 'CANCELADO',
  INADIMPLENTE = 'INADIMPLENTE',
}

export enum SubscriptionPaymentMethod {
  A_VISTA = 'A_VISTA',
  DEBITO = 'DEBITO',
  CREDITO = 'CREDITO',
  PARCELADO = 'PARCELADO',
}

// MEN-06 — meio da mensalidade, independente do número de parcelas.
export enum MeioMensalidade {
  BOLETO = 'BOLETO',
  PIX = 'PIX',
  CREDITO = 'CREDITO',
  DEBITO = 'DEBITO',
}

/** `payment_method` legado derivado do meio + parcelas (tela de Assinaturas do painel). */
export function paymentMethodLegado(meio: MeioMensalidade | null, parcelas: number): SubscriptionPaymentMethod {
  if (parcelas > 1) return SubscriptionPaymentMethod.PARCELADO;
  if (meio === MeioMensalidade.CREDITO) return SubscriptionPaymentMethod.CREDITO;
  if (meio === MeioMensalidade.DEBITO) return SubscriptionPaymentMethod.DEBITO;
  return SubscriptionPaymentMethod.A_VISTA;
}

@Entity('driver_subscriptions')
export class DriverSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'plan_id' })
  planId: string;

  @Column({ name: 'started_at', type: 'timestamp' })
  startedAt: Date;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'enum', enum: SubscriptionStatus, default: SubscriptionStatus.ATIVO })
  status: SubscriptionStatus;

  @Column({ name: 'payment_method', type: 'enum', enum: SubscriptionPaymentMethod, default: SubscriptionPaymentMethod.A_VISTA })
  paymentMethod: SubscriptionPaymentMethod;

  @Column({ type: 'smallint', default: 1 })
  installments: number;

  // MEN-06 — NULL = registro legado sem meio informado.
  @Column({ type: 'varchar', length: 10, nullable: true })
  meio: MeioMensalidade | null;
}
