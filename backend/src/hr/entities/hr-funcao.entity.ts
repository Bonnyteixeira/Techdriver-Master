import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum HrNivelHierarquico {
  DIRETORIA = 'Diretoria',
  GERENCIA = 'Gerência',
  SUPERVISAO = 'Supervisão',
  OPERACIONAL = 'Operacional',
  ESTAGIARIO = 'Estagiário',
}

// permissoesPadrao é o formato PLANO { [moduloId]: { [itemSlug]: boolean } } do
// protótipo de RH — deliberadamente independente do formato aninhado
// { habilitado, itens } usado por AdminCargo/Tenant.enabledModules (mesma
// taxonomia de 28 módulos, fonte diferente, ver CLAUDE.md). NÃO confundir os dois.
@Entity('hr_funcoes')
export class HrFuncao {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string | null;
  @Column({ name: 'departamento_id', type: 'uuid', nullable: true }) departamentoId: string | null;
  @Column({ name: 'nivel_hierarquico', type: 'enum', enum: HrNivelHierarquico, default: HrNivelHierarquico.OPERACIONAL })
  nivelHierarquico: HrNivelHierarquico;

  @Column({ name: 'permissoes_padrao', type: 'jsonb', default: () => "'{}'" })
  permissoesPadrao: Record<string, Record<string, boolean>>;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
