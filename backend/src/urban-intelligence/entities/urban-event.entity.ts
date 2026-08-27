import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum UrbanEventTipo {
  SHOW = 'SHOW',
  FEIRA = 'FEIRA',
  CONGRESSO = 'CONGRESSO',
  EXPOSICAO = 'EXPOSICAO',
  ESPORTIVO = 'ESPORTIVO',
  FESTA_REGIONAL = 'FESTA_REGIONAL',
}

export enum UrbanEventImpacto {
  BAIXO = 'BAIXO',
  MEDIO = 'MEDIO',
  ALTO = 'ALTO',
  MUITO_ALTO = 'MUITO_ALTO',
}

export enum UrbanEventStatus {
  PLANEJADO = 'PLANEJADO',
  EM_ANDAMENTO = 'EM_ANDAMENTO',
  ENCERRADO = 'ENCERRADO',
  CANCELADO = 'CANCELADO',
}

// Evento Urbano — aba "Eventos Urbanos" da Central de Inteligência Urbana.
// Alimenta o Dashboard Urbano (eventos ativos), Insights Urbanos (correlação
// com demanda) e o mapa/bottom-sheet do app ("Central da Cidade").
@Entity('urban_events')
export class UrbanEvent {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'cidade_id', type: 'uuid' }) cidadeId: string;

  @Column() nome: string;
  @Column({ type: 'enum', enum: UrbanEventTipo }) tipo: UrbanEventTipo;

  @Column({ name: 'data_inicio', type: 'timestamp' }) dataInicio: Date;
  @Column({ name: 'data_fim', type: 'timestamp' }) dataFim: Date;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true }) lat: number | null;
  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true }) lng: number | null;
  @Column({ name: 'raio_impacto_metros', type: 'int', default: 1000 }) raioImpactoMetros: number;

  @Column({ name: 'impacto_esperado', type: 'enum', enum: UrbanEventImpacto, default: UrbanEventImpacto.MEDIO })
  impactoEsperado: UrbanEventImpacto;

  @Column({ type: 'enum', enum: UrbanEventStatus, default: UrbanEventStatus.PLANEJADO })
  status: UrbanEventStatus;

  @Column({ type: 'text', nullable: true }) local: string | null;
  @Column({ type: 'text', nullable: true }) descricao: string | null;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
