import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum GeofenceStatus {
  ATIVA = 'Ativa',
  INATIVA = 'Inativa',
}

export enum GeofenceTipoCobertura {
  CIDADE_INTEIRA = 'CIDADE_INTEIRA',
  PERSONALIZADA = 'PERSONALIZADA',
}

export enum GeofenceTipoDesenho {
  POLIGONO = 'POLIGONO',
  CIRCULO = 'CIRCULO',
}

// tenant_id NULL = cerca de rede (criada pela Matriz, visível para todas as
// franquias — mesmo padrão de visibilidade do protótipo local). cidade_nome NÃO é
// coluna própria: resolvida por lookup contra CitiesService (mesmo padrão do
// Corporativo/Central de Despacho — Map id→nome, não denormalizado na linha).
@Entity('geofences')
export class Geofence {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string | null;
  @Column({ type: 'enum', enum: GeofenceStatus, default: GeofenceStatus.ATIVA }) status: GeofenceStatus;

  @Column({ name: 'cidade_id', type: 'uuid' }) cidadeId: string;

  @Column({ name: 'tipo_cobertura', type: 'enum', enum: GeofenceTipoCobertura, default: GeofenceTipoCobertura.PERSONALIZADA })
  tipoCobertura: GeofenceTipoCobertura;

  @Column({ name: 'tipo_desenho', type: 'enum', enum: GeofenceTipoDesenho, default: GeofenceTipoDesenho.POLIGONO })
  tipoDesenho: GeofenceTipoDesenho;

  @Column({ type: 'jsonb', default: () => "'[]'" }) poligono: { lat: number; lng: number }[];
  @Column({ name: 'circulo_centro', type: 'jsonb', nullable: true }) circuloCentro: { lat: number; lng: number } | null;
  @Column({ name: 'circulo_raio_metros', type: 'decimal', precision: 10, scale: 2, default: 0 }) circuloRaioMetros: number;

  @Column({ type: 'jsonb' }) centro: { lat: number; lng: number };
  @Column({ name: 'area_km2', type: 'decimal', precision: 10, scale: 2, default: 0 }) areaKm2: number;

  @Column({ name: 'categorias_todas', default: true }) categoriasTodas: boolean;
  @Column({ name: 'categorias_ids', type: 'jsonb', default: () => "'[]'" }) categoriasIds: string[];

  @Column({ type: 'jsonb' }) regras: {
    permitirEmbarque: boolean;
    permitirDesembarque: boolean;
    permitirInicioCorrida: boolean;
    permitirFinalizacaoCorrida: boolean;
  };

  @Column({ default: '#0055FF' }) cor: string;
  @Column({ type: 'int', default: 35 }) transparencia: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
