import { Column, Entity, PrimaryColumn } from 'typeorm';

// Gate 12.1 — o "dia corrente" de Analytics, já agregado, 1 linha por tenant.
// Mesma forma de uma linha de analytics_rollup_diario (para somar direto por
// cima do histórico), MAIS os contadores operacionais que antes vinham de
// fan-out para MotoristasService / PassageirosService / TrackingService.
//
// Atualizada por AnalyticsLiveSnapshotService.refresh() a cada 30s (job BullMQ).
// Cache derivado: reconstruível a qualquer momento; nunca é livro-razão.
@Entity('analytics_live_snapshot')
export class AnalyticsLiveSnapshot {
  @PrimaryColumn('uuid', { name: 'tenant_id' })
  tenantId!: string;

  @Column({ type: 'date' })
  dia!: string;

  @Column({ name: 'corridas_total', type: 'int', default: 0 })
  corridasTotal!: number;

  @Column({ name: 'corridas_finalizadas', type: 'int', default: 0 })
  corridasFinalizadas!: number;

  @Column({ name: 'corridas_canceladas', type: 'int', default: 0 })
  corridasCanceladas!: number;

  @Column({ name: 'corridas_aceitas', type: 'int', default: 0 })
  corridasAceitas!: number;

  @Column({ name: 'corridas_com_motorista', type: 'int', default: 0 })
  corridasComMotorista!: number;

  @Column({ name: 'por_status', type: 'jsonb', default: () => `'{}'::jsonb` })
  porStatus!: Record<string, number>;

  @Column({ name: 'receita_bruta', type: 'numeric', precision: 16, scale: 2, default: 0 })
  receitaBruta!: string;

  @Column({ name: 'receita_liquida', type: 'numeric', precision: 16, scale: 2, default: 0 })
  receitaLiquida!: string;

  @Column({ name: 'espera_soma_min', type: 'numeric', precision: 16, scale: 4, default: 0 })
  esperaSomaMin!: string;

  @Column({ name: 'espera_count', type: 'int', default: 0 })
  esperaCount!: number;

  @Column({ name: 'embarque_soma_min', type: 'numeric', precision: 16, scale: 4, default: 0 })
  embarqueSomaMin!: string;

  @Column({ name: 'embarque_count', type: 'int', default: 0 })
  embarqueCount!: number;

  @Column({ name: 'viagem_soma_min', type: 'numeric', precision: 16, scale: 4, default: 0 })
  viagemSomaMin!: string;

  @Column({ name: 'viagem_count', type: 'int', default: 0 })
  viagemCount!: number;

  @Column({ name: 'por_hora', type: 'jsonb', default: () => `'{}'::jsonb` })
  porHora!: Record<string, { total: number; aceitas: number }>;

  @Column({ name: 'por_forma_pagamento', type: 'jsonb', default: () => `'{}'::jsonb` })
  porFormaPagamento!: Record<string, number>;

  @Column({ name: 'por_metodo_corrida', type: 'jsonb', default: () => `'{}'::jsonb` })
  porMetodoCorrida!: Record<string, number>;

  @Column({ name: 'cancelamento_motivos', type: 'jsonb', default: () => `'{}'::jsonb` })
  cancelamentoMotivos!: Record<string, number>;

  // ── contadores operacionais (antes: fan-out para 3 services) ──────────
  @Column({ name: 'motoristas_ativos', type: 'int', default: 0 })
  motoristasAtivos!: number;

  @Column({ name: 'motoristas_online', type: 'int', default: 0 })
  motoristasOnline!: number;

  @Column({ name: 'motoristas_total', type: 'int', default: 0 })
  motoristasTotal!: number;

  @Column({ name: 'avaliacao_media', type: 'numeric', precision: 4, scale: 2, default: 0 })
  avaliacaoMedia!: string;

  @Column({ name: 'passageiros_ativos', type: 'int', default: 0 })
  passageirosAtivos!: number;

  @Column({ name: 'passageiros_total', type: 'int', default: 0 })
  passageirosTotal!: number;

  @Column({ name: 'corridas_andamento', type: 'int', default: 0 })
  corridasAndamento!: number;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
