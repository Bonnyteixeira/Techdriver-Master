import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// Gate Final — rollup DIÁRIO de heatmap_snapshots, colapsado por tenant, pra
// tirar o Modo 1 (Rede Completa) do caminho O(tenants × células × horas) em
// runtime. Ver comentário completo na migration 1700000138000. Quatro
// naturezas de linha na mesma tabela, distinguidas por (tenant_id, cell_lat):
//   tenant_id NULL,     cell SET  → célula de rede (hora 0..23)
//   tenant_id NULL,     cell NULL → total de rede (hora = -1)
//   tenant_id NOT NULL, cell NULL, hora = -1  → total do tenant no dia
//   tenant_id NOT NULL, cell NULL, hora 0..23 → hora do tenant no dia
@Entity('heatmap_network_snapshots')
@Index('idx_heatmap_network_snapshots_data', ['dataReferencia'])
export class HeatmapNetworkSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid', { name: 'tenant_id', nullable: true })
  tenantId!: string | null;

  @Column({ name: 'cell_lat', type: 'numeric', precision: 6, scale: 2, nullable: true })
  cellLat!: string | null;

  @Column({ name: 'cell_lng', type: 'numeric', precision: 6, scale: 2, nullable: true })
  cellLng!: string | null;

  @Column({ name: 'data_referencia', type: 'date' })
  dataReferencia!: string;

  @Column({ name: 'hora_referencia', type: 'smallint', default: -1 })
  horaReferencia!: number;

  @Column({ type: 'int', default: 0 })
  corridas!: number;

  @Column({ name: 'corridas_finalizadas', type: 'int', default: 0 })
  corridasFinalizadas!: number;

  @Column({ name: 'corridas_canceladas', type: 'int', default: 0 })
  corridasCanceladas!: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  receita!: string;

  // Só preenchido na linha de total de rede (tenant_id NULL, hora = -1).
  @Column({ name: 'regioes_ativas', type: 'int', nullable: true })
  regioesAtivas!: number | null;

  // Componentes do centróide ponderado do tenant no dia — só na linha de
  // total do tenant (evita reler células por tenant em escopo de rede).
  @Column({ name: 'centro_lat_soma', type: 'double precision', default: 0 })
  centroLatSoma!: number;

  @Column({ name: 'centro_lng_soma', type: 'double precision', default: 0 })
  centroLngSoma!: number;

  @Column({ name: 'centro_peso', type: 'int', default: 0 })
  centroPeso!: number;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
