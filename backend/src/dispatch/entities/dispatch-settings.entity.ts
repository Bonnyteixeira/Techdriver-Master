import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

// Uma linha por escopo (Matriz = tenantId null → sentinela "REDE" do mock antigo, ou
// uma franquia específica) — cada tela (Métodos, Raio, Exceções, Configurações Gerais)
// grava só a própria coluna, sem tocar nas outras. Sem constraint de unicidade em
// tenantId porque Postgres não deduplica NULLs; a garantia de uma linha por escopo é
// feita em código (find-then-upsert), mesmo padrão de SecurityRule/SettingsService.
@Entity('dispatch_settings')
export class DispatchSettings {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column({ type: 'jsonb', nullable: true }) metodos: Record<string, any> | null;
  @Column({ type: 'jsonb', nullable: true }) raio: Record<string, any> | null;
  @Column({ type: 'jsonb', nullable: true }) excecoes: Record<string, any> | null;
  @Column({ type: 'jsonb', nullable: true }) gerais: Record<string, any> | null;
}
