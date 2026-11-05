import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// RN-051 / T-08 — um registro por evento de webhook já processado
// (UNIQUE provider+event_id): o gateway reentrega o mesmo evento (retry de
// rede, fila do provedor) e o efeito — aprovar, estornar, despachar — nunca
// roda duas vezes. Sem tenant_id: o evento chega antes de se saber o tenant e
// só o contexto de rede do webhook grava aqui (migration 1700000200000).
@Entity('webhook_events')
export class WebhookEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  provider: string;

  @Column({ name: 'event_id', type: 'varchar', length: 200 })
  eventId: string;

  @Column({ name: 'tenant_payment_provider_id', type: 'uuid', nullable: true })
  tenantPaymentProviderId: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  resultado: string | null;

  @CreateDateColumn({ name: 'recebido_em' })
  recebidoEm: Date;
}
