import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export type NivelHierarquico = 'Estrategico' | 'Tatico' | 'Operacional';

export const NIVEIS_HIERARQUICOS: NivelHierarquico[] = ['Estrategico', 'Tatico', 'Operacional'];

// Mesma forma que Tenant.enabledModules (franquias/pages/Cadastro.tsx) e o
// PermissoesState do mock de RH — { [moduloId]: { habilitado, itens: { [itemSlug]: boolean } } }.
// Guardado como JSONB porque a lista de módulos/itens vive no frontend
// (frontend/src/lib/modulosPermissao.ts), não é um schema fixo aqui.
export type PermissoesCargo = Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;

@Entity('admin_cargos')
export class AdminCargo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  nome: string;

  @Column({ type: 'text', nullable: true })
  descricao: string;

  @Column({ name: 'nivel_hierarquico', type: 'enum', enum: NIVEIS_HIERARQUICOS, default: 'Operacional' })
  nivelHierarquico: NivelHierarquico;

  @Column({ name: 'permissoes_padrao', type: 'jsonb', default: '{}' })
  permissoesPadrao: PermissoesCargo;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
