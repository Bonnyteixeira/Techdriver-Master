import { Column, Entity, PrimaryColumn } from 'typeorm';

export const REDE_SENTINEL = '00000000-0000-0000-0000-000000000000';

// Gate 12.1 (FASE 2) — histórico do rollup CONSOLIDADO em 1 linha/tenant.
// getExecutivo/Financeiro/Operacional/Corridas leem esta linha (+ o live
// snapshot) em vez de rodar ~9 agregações em analytics_rollup_diario.
@Entity('analytics_hist_consolidado')
export class AnalyticsHistConsolidado {
  @PrimaryColumn('uuid', { name: 'tenant_id' })
  tenantId!: string;

  @Column({ type: 'bigint', default: 0 }) total!: string;
  @Column({ type: 'bigint', default: 0 }) finalizadas!: string;
  @Column({ type: 'bigint', default: 0 }) canceladas!: string;
  @Column({ type: 'bigint', default: 0 }) aceitas!: string;
  @Column({ name: 'com_motorista', type: 'bigint', default: 0 }) comMotorista!: string;
  @Column({ name: 'receita_bruta', type: 'numeric', precision: 18, scale: 2, default: 0 }) receitaBruta!: string;
  @Column({ name: 'receita_liquida', type: 'numeric', precision: 18, scale: 2, default: 0 }) receitaLiquida!: string;
  @Column({ name: 'espera_soma_min', type: 'numeric', precision: 18, scale: 4, default: 0 }) esperaSomaMin!: string;
  @Column({ name: 'espera_count', type: 'bigint', default: 0 }) esperaCount!: string;
  @Column({ name: 'embarque_soma_min', type: 'numeric', precision: 18, scale: 4, default: 0 }) embarqueSomaMin!: string;
  @Column({ name: 'embarque_count', type: 'bigint', default: 0 }) embarqueCount!: string;
  @Column({ name: 'viagem_soma_min', type: 'numeric', precision: 18, scale: 4, default: 0 }) viagemSomaMin!: string;
  @Column({ name: 'viagem_count', type: 'bigint', default: 0 }) viagemCount!: string;

  @Column({ name: 'por_status', type: 'jsonb', default: () => `'{}'::jsonb` }) porStatus!: Record<string, number>;
  @Column({ name: 'por_hora', type: 'jsonb', default: () => `'{}'::jsonb` }) porHora!: Record<string, { total: number; aceitas: number }>;
  @Column({ name: 'por_forma_pagamento', type: 'jsonb', default: () => `'{}'::jsonb` }) porFormaPagamento!: Record<string, number>;
  @Column({ name: 'por_metodo_corrida', type: 'jsonb', default: () => `'{}'::jsonb` }) porMetodoCorrida!: Record<string, number>;
  @Column({ name: 'cancelamento_motivos', type: 'jsonb', default: () => `'{}'::jsonb` }) cancelamentoMotivos!: Record<string, number>;
  @Column({ name: 'por_dia_semana', type: 'jsonb', default: () => `'{}'::jsonb` }) porDiaSemana!: Record<string, number>;
  @Column({ name: 'receita_por_dia', type: 'jsonb', default: () => `'[]'::jsonb` }) receitaPorDia!: { dia: string; valor: number }[];
  @Column({ name: 'corridas_por_dia', type: 'jsonb', default: () => `'[]'::jsonb` }) corridasPorDia!: { dia: string; total: number }[];
  @Column({ name: 'receita_por_mes', type: 'jsonb', default: () => `'[]'::jsonb` }) receitaPorMes!: { mes: string; valor: number }[];

  @Column({ name: 'mes_total', type: 'bigint', default: 0 }) mesTotal!: string;
  @Column({ name: 'mes_finalizadas', type: 'bigint', default: 0 }) mesFinalizadas!: string;
  @Column({ name: 'mes_canceladas', type: 'bigint', default: 0 }) mesCanceladas!: string;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' }) updatedAt!: Date;
}
