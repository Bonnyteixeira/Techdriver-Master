import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Biblioteca de configurações prontas de despacho (ex.: "Modelo Uber", "Modelo
// Cooperativa") — configuracoes é um snapshot completo do formato de DispatchSettings
// .metodos, aplicado de uma vez sobre a linha ativa via DispatchService.applyModel().
// padrao=true marca os 5 modelos semeados automaticamente (ver DispatchService.
// seedDefaultModels) — não podem ser removidos, só usados como ponto de partida.
@Entity('dispatch_models')
export class DispatchModel {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string | null;
  @Column({ name: 'metodo_principal' }) metodoPrincipal: string;
  @Column({ type: 'jsonb' }) configuracoes: Record<string, any>;
  @Column({ default: false }) padrao: boolean;

  @CreateDateColumn({ name: 'criado_em' }) criadoEm: Date;
}
