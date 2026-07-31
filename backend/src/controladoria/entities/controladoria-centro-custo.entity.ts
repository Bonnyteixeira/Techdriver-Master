import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// P8 (hardening) — módulo Controladoria: centros de custo viviam só em
// localStorage no frontend (achado da auditoria de hardening, fork
// financeiro). Entidade simples, sem relação formal com outras tabelas
// (mesmo padrão de categoriaId em Dispatch/Corporate — resolvido por lookup
// quando precisa exibir nome, nunca por join).
@Entity('controladoria_centros_custo')
export class ControladoriaCentroCusto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  nome: string;

  @Column({ nullable: true })
  descricao: string | null;

  @Column({ nullable: true })
  responsavel: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
