import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum DynamicFareStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

export enum DynamicFareApplication {
  TODAS = 'TODAS',
  ESPECIFICAS = 'ESPECIFICAS',
}

export interface DynamicFareTimeRange {
  id: string;
  horaInicio: string;
  horaFim: string;
  percentual: number;
}

@Entity('dynamic_fare_rules')
export class DynamicFareRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  nome: string;

  @Column({ type: 'text', nullable: true })
  descricao: string;

  @Column({ type: 'enum', enum: DynamicFareStatus, default: DynamicFareStatus.ATIVO })
  status: DynamicFareStatus;

  // Nomes dos dias da semana em português (mesmo padrão de DIAS_SEMANA do
  // frontend, ex.: "Segunda-feira") — não um enum fechado, pra não duplicar a
  // lista em dois lugares com risco de desalinhar.
  @Column({ type: 'jsonb', default: '[]' })
  dias: string[];

  @Column({ type: 'jsonb', default: '[]' })
  horarios: DynamicFareTimeRange[];

  @Column({ type: 'enum', enum: DynamicFareApplication, default: DynamicFareApplication.TODAS })
  aplicacao: DynamicFareApplication;

  @Column({ name: 'categorias_ids', type: 'jsonb', default: '[]' })
  categoriasIds: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
