import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Histórico de publicações do site institucional. Cada "Publicar" grava aqui
// a FOTO COMPLETA do que ficou no ar (todas as seções publicadas naquele
// momento), não só o que mudou — restaurar uma versão é então copiar a foto
// para o rascunho, sem precisar reconstruir nada a partir de diffs.
// Imutável: nunca atualizada nem apagada pela aplicação.
@Entity('site_content_versions')
export class SiteContentVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Sequencial legível ("Versão 12") — SERIAL no banco, nunca calculado na aplicação. */
  @Column({ type: 'int', generated: 'increment', unique: true })
  numero: number;

  /** chave da seção → conteúdo publicado naquele momento. */
  @Column({ type: 'jsonb' })
  conteudo: Record<string, Record<string, unknown>>;

  /** Seções que mudaram nesta publicação. */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  chaves: string[];

  @Column({ name: 'autor_id', type: 'uuid', nullable: true })
  autorId: string | null;

  @Column({ name: 'autor_nome', type: 'varchar', length: 200, nullable: true })
  autorNome: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
