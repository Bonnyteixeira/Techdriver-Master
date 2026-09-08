import { Column, Entity, PrimaryColumn } from 'typeorm';

// Gate Final — DISTINCT exato da janela móvel trailing ({7,15,30,90} dias) por
// tenant, calculado pelo engine 1×/dia. O endpoint lê daqui para as janelas
// padrão da UI (0 DISTINCT em runtime).
@Entity('heatmap_window_uniques')
export class HeatmapWindowUniques {
  @PrimaryColumn('uuid', { name: 'tenant_id' })
  tenantId!: string;

  @PrimaryColumn({ name: 'janela_dias', type: 'smallint' })
  janelaDias!: number;

  @Column({ name: 'motoristas_unicos', type: 'int', default: 0 })
  motoristasUnicos!: number;

  @Column({ name: 'passageiros_unicos', type: 'int', default: 0 })
  passageirosUnicos!: number;

  @Column({ name: 'computed_at', type: 'timestamptz', default: () => 'now()' })
  computedAt!: Date;
}
