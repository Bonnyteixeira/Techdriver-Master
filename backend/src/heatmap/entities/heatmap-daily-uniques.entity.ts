import { Column, Entity, PrimaryColumn } from 'typeorm';

// Gate Final — DISTINCT diário de motoristas/passageiros por tenant, calculado
// pelo engine no recompute (nunca em runtime). Uma linha por (tenant, dia).
@Entity('heatmap_daily_uniques')
export class HeatmapDailyUniques {
  @PrimaryColumn('uuid', { name: 'tenant_id' })
  tenantId!: string;

  @PrimaryColumn({ type: 'date' })
  dia!: string;

  @Column({ name: 'motoristas_unicos', type: 'int', default: 0 })
  motoristasUnicos!: number;

  @Column({ name: 'passageiros_unicos', type: 'int', default: 0 })
  passageirosUnicos!: number;

  @Column({ type: 'int', default: 0 })
  corridas!: number;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
