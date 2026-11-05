import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum DynamicFareStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

export enum DynamicFareApplication {
  TODAS = 'TODAS',
  ESPECIFICAS = 'ESPECIFICAS',
}

// Achado 6 — tipo de acréscimo da faixa de horário.
export enum DynamicFareChargeType {
  PERCENTUAL = 'PERCENTUAL', // +X% sobre a tarifa base
  FIXO = 'FIXO',             // +R$ Y (valor absoluto)
  MISTO = 'MISTO',           // +X% + R$ Y
}

// Achado 7 — escopo geográfico da regra.
export enum DynamicFareGeoScope {
  QUALQUER = 'QUALQUER',                 // ignora geografia (default — compat)
  ORIGEM = 'ORIGEM',                     // aplica se a ORIGEM está numa das cercas
  DESTINO = 'DESTINO',                   // aplica se o DESTINO está numa das cercas
  ORIGEM_OU_DESTINO = 'ORIGEM_OU_DESTINO',
}

export interface DynamicFareTimeRange {
  id: string;
  horaInicio: string;
  horaFim: string;
  percentual: number;
  // Achado 6 — default PERCENTUAL preserva o comportamento de faixas antigas.
  tipo?: DynamicFareChargeType;
  valorFixo?: number;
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

  // Achado 5 — prioridade da regra. No modo PRIORIDADE do tenant, só a(s)
  // regra(s) de maior prioridade entre as que casam entram no cálculo.
  // No modo SOMA (default) é ignorado. Índice p/ o motor ordenar sem sort.
  @Index('idx_dynamic_fare_rules_prioridade')
  @Column({ type: 'int', default: 0 })
  prioridade: number;

  // Achado 7 — cercas geográficas (ids da tabela `geofences`) e como aplicá-las.
  @Column({ name: 'geofence_ids', type: 'jsonb', default: '[]' })
  geofenceIds: string[];

  @Column({ name: 'geo_escopo', type: 'enum', enum: DynamicFareGeoScope, default: DynamicFareGeoScope.QUALQUER })
  geoEscopo: DynamicFareGeoScope;

  // F2-12 — índice mínimo de demanda (pedidos aguardando ÷ motoristas ONLINE)
  // para a regra valer. NULL = não depende de demanda (migration 1700000233000).
  @Column({
    name: 'demanda_minima', type: 'decimal', precision: 6, scale: 2, nullable: true,
    transformer: { to: (v: number | null | undefined) => v, from: (v: string | null) => (v == null ? null : Number(v)) },
  })
  demandaMinima: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

// Achado 5 — configuração de combinação de regras por tenant.
export enum DynamicFareCombineMode {
  SOMA = 'SOMA',           // todas as regras que casam somam (default histórico)
  PRIORIDADE = 'PRIORIDADE', // só a(s) de maior `prioridade` entre as que casam
}

@Entity('dynamic_fare_tenant_config')
export class DynamicFareTenantConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('uq_dynamic_fare_tenant_config_tenant', { unique: true })
  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'modo_combinacao', type: 'enum', enum: DynamicFareCombineMode, default: DynamicFareCombineMode.SOMA })
  modoCombinacao: DynamicFareCombineMode;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
