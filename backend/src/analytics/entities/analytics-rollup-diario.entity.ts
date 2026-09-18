import { Column, Entity, PrimaryColumn, Index } from 'typeorm';

// Gate 11 — Analytics Rollup Engine.
// Uma linha por (tenant_id, dia). Concentra TUDO que os 4 endpoints pesados
// (executivo/financeiro/operacional/corridas) precisam de `corridas` + `payments`
// para um dia fechado — para que a leitura do histórico seja O(dias × tenants),
// não O(corridas). O dia corrente NUNCA sai daqui: é sempre lido ao vivo
// (poucos milhares de linhas) e somado por cima.
//
// Reconciliação: SUM(rollup) tem de bater EXATAMENTE com SUM(corridas)/SUM(payments)
// para dia < hoje. É um cache derivado, reconstruível a qualquer momento pelo
// backfill — não é um segundo livro-razão.
@Entity('analytics_rollup_diario')
@Index('idx_ard_dia', ['dia'])
export class AnalyticsRollupDiario {
  @PrimaryColumn('uuid', { name: 'tenant_id' })
  tenantId!: string;

  @PrimaryColumn({ type: 'date' })
  dia!: string; // AAAA-MM-DD (fuso America/Sao_Paulo, mesmo do banco)

  // ── contagens de corrida (por created_at::date) ──────────────────────
  @Column({ name: 'corridas_total', type: 'int', default: 0 })
  corridasTotal!: number;

  @Column({ name: 'corridas_finalizadas', type: 'int', default: 0 })
  corridasFinalizadas!: number;

  @Column({ name: 'corridas_canceladas', type: 'int', default: 0 })
  corridasCanceladas!: number;

  // "aceita" = saiu de SOLICITADA/BUSCANDO_MOTORISTA (mesma def. do getOperacional)
  @Column({ name: 'corridas_aceitas', type: 'int', default: 0 })
  corridasAceitas!: number;

  @Column({ name: 'corridas_com_motorista', type: 'int', default: 0 })
  corridasComMotorista!: number;

  // { SOLICITADA: n, FINALIZADA: n, ... } — para o "fluxo operacional"
  @Column({ name: 'por_status', type: 'jsonb', default: () => `'{}'::jsonb` })
  porStatus!: Record<string, number>;

  // ── receita (payments APROVADO, por created_at::date) ────────────────
  @Column({ name: 'receita_bruta', type: 'numeric', precision: 16, scale: 2, default: 0 })
  receitaBruta!: string;

  @Column({ name: 'receita_liquida', type: 'numeric', precision: 16, scale: 2, default: 0 })
  receitaLiquida!: string;

  // ── médias incrementais (soma + count, para média exata ao consolidar) ─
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

  // ── distribuições (jsonb) ───────────────────────────────────────────
  // { "0": {"total": n, "aceitas": n}, "1": {...}, ... } — por hora do dia
  @Column({ name: 'por_hora', type: 'jsonb', default: () => `'{}'::jsonb` })
  porHora!: Record<string, { total: number; aceitas: number }>;

  // { PIX: n, CARTAO_CREDITO: n, ... } — payments.method
  @Column({ name: 'por_forma_pagamento', type: 'jsonb', default: () => `'{}'::jsonb` })
  porFormaPagamento!: Record<string, number>;

  // { PIX: n, DINHEIRO: n, ... } — corridas.pagamento_metodo
  @Column({ name: 'por_metodo_corrida', type: 'jsonb', default: () => `'{}'::jsonb` })
  porMetodoCorrida!: Record<string, number>;

  // { PASSAGEIRO_CANCELOU: n, ... } — corridas.cancelamento_motivo
  @Column({ name: 'cancelamento_motivos', type: 'jsonb', default: () => `'{}'::jsonb` })
  cancelamentoMotivos!: Record<string, number>;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
