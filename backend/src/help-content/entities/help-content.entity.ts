import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export type HelpContentStatus = 'ATIVO' | 'INATIVO';

export const HELP_CONTENT_STATUSES: HelpContentStatus[] = ['ATIVO', 'INATIVO'];

// Conteúdo corporativo global (TGHS — TechDriver Global Help System), não
// escopado por tenant: administrado só pela Matriz (MASTER_ADMIN/SUPER_ADMIN)
// via Plataforma & Integrações → Central de Ajuda Global, lido por qualquer
// usuário autenticado em qualquer franquia através do componente <GlobalHelp/>.
// Exclusão é sempre lógica (status=INATIVO) — nunca DELETE físico, por regra
// de negócio explícita do TGHS.
@Entity('help_contents')
export class HelpContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  codigo: string;

  @Column()
  modulo: string;

  @Column({ nullable: true })
  subpagina: string;

  @Column({ nullable: true })
  campo: string;

  @Column()
  titulo: string;

  @Column({ type: 'text' })
  descricao: string;

  @Column({ type: 'text', nullable: true })
  exemplo: string;

  @Column({ type: 'text', nullable: true })
  impacto: string;

  // Exibido como "Recomendação" no tooltip (<GlobalHelp/>) e como "Boas
  // Práticas" na tela de administração — mesmo campo, dois rótulos.
  @Column({ name: 'boas_praticas', type: 'text', nullable: true })
  boasPraticas: string;

  @Column({ type: 'text', nullable: true })
  observacoes: string;

  @Column({ type: 'enum', enum: HELP_CONTENT_STATUSES, default: 'ATIVO' })
  status: HelpContentStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
