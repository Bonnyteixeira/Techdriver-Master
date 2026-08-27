import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum StrategicPointTipo {
  HOSPITAL = 'HOSPITAL',
  AEROPORTO = 'AEROPORTO',
  RODOVIARIA = 'RODOVIARIA',
  UNIVERSIDADE = 'UNIVERSIDADE',
  SHOPPING = 'SHOPPING',
  ESTADIO = 'ESTADIO',
  PARQUE = 'PARQUE',
  PONTO_TURISTICO = 'PONTO_TURISTICO',
}

// Ponto Estratégico — aba "Pontos Estratégicos" da Central de Inteligência
// Urbana. tenant_id NULL = ponto de rede (cadastrado pela Matriz, visível a
// todas as franquias e ao app do passageiro/motorista), mesmo padrão de
// Geofence/UrbanEvent.
@Entity('strategic_points')
export class StrategicPoint {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'cidade_id', type: 'uuid' }) cidadeId: string;

  @Column() nome: string;
  @Column({ type: 'enum', enum: StrategicPointTipo }) tipo: StrategicPointTipo;

  @Column({ type: 'decimal', precision: 10, scale: 7 }) lat: number;
  @Column({ type: 'decimal', precision: 10, scale: 7 }) lng: number;

  @Column({ type: 'text', nullable: true }) endereco: string | null;
  @Column({ type: 'text', nullable: true }) descricao: string | null;
  @Column({ default: true }) ativo: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
