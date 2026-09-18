import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// Gate Mapa de Calor Enterprise — uma linha por (tenant, célula, dia, hora).
//
// Grade fixa GRID_DEG (0,05° ≈ 5,5 km). Colapsa milhões de corridas numa
// contagem O(células × dias × horas) — limitada por natureza (uma região
// metropolitana ocupa ~100 células). O endpoint do mapa lê daqui + só o dia
// corrente ao vivo.
//
// hora_referencia = -1 e cell_lat/cell_lng NULL → linha de TOTAL DO DIA do
// tenant: contagens DISTINCT exatas de motoristas/passageiros, que não podem
// ser reconstruídas somando células (dupla contagem). Toda métrica de KPI
// (rede/franquia/comparativo) sai dessas linhas; o blob de calor sai das
// linhas de célula.
@Entity('heatmap_snapshots')
@Index('idx_heatmap_snapshots_tenant_data', ['tenantId', 'dataReferencia'])
export class HeatmapSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid', { name: 'tenant_id' })
  tenantId!: string;

  // NULL só na linha de total do dia.
  @Column({ name: 'cell_lat', type: 'numeric', precision: 6, scale: 2, nullable: true })
  cellLat!: string | null;

  @Column({ name: 'cell_lng', type: 'numeric', precision: 6, scale: 2, nullable: true })
  cellLng!: string | null;

  @Column({ name: 'data_referencia', type: 'date' })
  dataReferencia!: string; // AAAA-MM-DD (fuso America/Sao_Paulo, mesmo do banco)

  @Column({ name: 'hora_referencia', type: 'smallint', default: -1 })
  horaReferencia!: number; // 0..23 nas células; -1 na linha de total do dia

  @Column({ type: 'int', default: 0 })
  corridas!: number;

  @Column({ name: 'corridas_finalizadas', type: 'int', default: 0 })
  corridasFinalizadas!: number;

  @Column({ name: 'corridas_canceladas', type: 'int', default: 0 })
  corridasCanceladas!: number;

  @Column({ name: 'corridas_em_andamento', type: 'int', default: 0 })
  corridasEmAndamento!: number;

  @Column({ type: 'int', default: 0 })
  motoristas!: number;

  @Column({ type: 'int', default: 0 })
  passageiros!: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  receita!: string;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt!: Date;
}
