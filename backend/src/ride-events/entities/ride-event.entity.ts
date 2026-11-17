import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

// Log de auditoria operacional do ciclo de vida da corrida (Estados 01–10 do
// fluxo motorista). Cada transição real do ciclo grava uma linha aqui — é a
// fonte de verdade da "linha do tempo completa" exibida no Painel Master
// (VisualizarCorridaModal) e no histórico do app. `event` usa os nomes
// exatos do ciclo (RIDE_ACCEPTED, DRIVER_EN_ROUTE, DRIVER_ARRIVED,
// WAITING_PASSENGER, RIDE_STARTED, RIDE_IN_PROGRESS, RIDE_FINISHING,
// RIDE_COMPLETED) — sempre a mesma string usada no broadcast WebSocket (ver
// RideEventsService.registrar), nunca duas fontes de verdade divergentes.
@Entity('ride_events')
export class RideEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'ride_id' })
  rideId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  event: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  latitude: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  longitude: number | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
