import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { DreResultado, RegimeContabil } from '../controladoria-aggregation.service';

// UUID-zero = linha de REDE (consolidação da Matriz). Evita PK nullable
// (que o TypeORM não modela bem) sem perder a unicidade por (escopo, ...).
export const REDE_TENANT_SENTINEL = '00000000-0000-0000-0000-000000000000';

// Gate 12.1 — DRE materializada, 1 linha por (escopo, tenant, ano, mês, regime).
//
// Mês FECHADO   → cópia estável de controladoria_periodos.snapshot_dre.
// Mês CORRENTE  → recomputada por ControladoriaSnapshotService a cada 5 min.
//
// Analytics (getFinanceiroReal) e a IA consomem SÓ esta tabela — nunca mais
// rodam as ~11 queries do motor de DRE dentro de um request de dashboard.
@Entity('controladoria_snapshot')
export class ControladoriaSnapshot {
  @PrimaryColumn({ type: 'text' })
  escopo!: 'TENANT' | 'REDE';

  @PrimaryColumn('uuid', { name: 'tenant_id' })
  tenantId!: string; // REDE_TENANT_SENTINEL para REDE

  @PrimaryColumn({ type: 'int' })
  ano!: number;

  @PrimaryColumn({ type: 'int' })
  mes!: number;

  @PrimaryColumn({ type: 'text', default: 'competencia' })
  regime!: RegimeContabil;

  @Column({ type: 'boolean', default: false })
  fechado!: boolean;

  @Column({ type: 'jsonb' })
  dre!: DreResultado;

  @Column({ name: 'receita_bruta', type: 'numeric', precision: 16, scale: 2, default: 0 })
  receitaBruta!: string;

  @Column({ name: 'receita_liquida', type: 'numeric', precision: 16, scale: 2, default: 0 })
  receitaLiquida!: string;

  @Column({ name: 'resultado_operacional', type: 'numeric', precision: 16, scale: 2, default: 0 })
  resultadoOperacional!: string;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
