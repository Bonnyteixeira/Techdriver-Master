import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Rota Crítica — insumo curado manualmente (pela Matriz/franquia) pra aba
// "Mobilidade e Trânsito": um par origem/destino que a operação sabe ser
// sensível a congestionamento (ex.: acesso a um terminal, ponte, avenida
// principal). Avaliada ao vivo via MapsService.getRoute(..., {withTraffic:true})
// — não guarda nenhum dado de trânsito, só a definição da rota.
@Entity('critical_routes')
export class CriticalRoute {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'cidade_id', type: 'uuid' }) cidadeId: string;

  @Column() nome: string;

  @Column({ name: 'origem_endereco' }) origemEndereco: string;
  @Column({ name: 'origem_lat', type: 'decimal', precision: 10, scale: 7 }) origemLat: number;
  @Column({ name: 'origem_lng', type: 'decimal', precision: 10, scale: 7 }) origemLng: number;

  @Column({ name: 'destino_endereco' }) destinoEndereco: string;
  @Column({ name: 'destino_lat', type: 'decimal', precision: 10, scale: 7 }) destinoLat: number;
  @Column({ name: 'destino_lng', type: 'decimal', precision: 10, scale: 7 }) destinoLng: number;

  @Column({ default: true }) ativa: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
