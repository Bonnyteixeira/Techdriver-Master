import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export interface FiltrosSegmento {
  cidade: string;
  publico: 'PASSAGEIROS' | 'MOTORISTAS' | 'AMBOS';
  categoria: string;
  faixaEtariaMin: number | null;
  faixaEtariaMax: number | null;
  semCorridaHaDias: number | null;
}

@Entity('marketing_segments')
export class MarketingSegment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'jsonb' }) filtros: FiltrosSegmento;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
