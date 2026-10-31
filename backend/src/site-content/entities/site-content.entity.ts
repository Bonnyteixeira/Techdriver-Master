import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Conteúdo editável do site institucional (Painel Master › Site Institucional).
// Uma linha por SEÇÃO do site (`chave`, ex.: "inicio.carrossel"), com o que
// está no ar (`publicado`) e o que está sendo editado (`rascunho`) lado a lado:
// salvar nunca muda o site — só "Publicar" copia rascunho → publicado.
//
// Não é multi-tenant: o site é um só, da Matriz — mesma decisão de
// `app_versions` (sem tenant_id, fora do RLS por tenant). Escrita só pelos
// MASTER_ROLES; leitura pública só do `publicado`.
//
// A estrutura de cada seção (campos e textos padrão) NÃO mora aqui: é código
// (site-content.secoes.ts), validado a cada gravação. Seção sem linha = site
// mostra o padrão.
@Entity('site_content')
export class SiteContent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  chave: string;

  @Column({ type: 'jsonb', nullable: true })
  rascunho: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  publicado: Record<string, unknown> | null;

  @Column({ name: 'rascunho_atualizado_em', type: 'timestamp', nullable: true })
  rascunhoAtualizadoEm: Date | null;

  @Column({ name: 'rascunho_atualizado_por', type: 'varchar', length: 200, nullable: true })
  rascunhoAtualizadoPor: string | null;

  @Column({ name: 'publicado_em', type: 'timestamp', nullable: true })
  publicadoEm: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
