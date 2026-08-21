import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum HelpArticleStatus {
  RASCUNHO = 'RASCUNHO',
  PUBLICADO = 'PUBLICADO',
  ARQUIVADO = 'ARQUIVADO',
}

export interface HelpArticleAnexo {
  nome: string;
  url: string;
}

@Entity('help_articles')
export class HelpArticle {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'categoria_id', type: 'uuid', nullable: true }) categoriaId: string | null;

  @Column() titulo: string;
  @Column({ nullable: true }) resumo: string | null;
  @Column({ type: 'text' }) conteudo: string;
  @Column({ type: 'jsonb', default: [] }) tags: string[];

  @Column({ type: 'varchar', default: HelpArticleStatus.RASCUNHO }) status: HelpArticleStatus;
  // Aparece na seção "Central de Avisos Importantes" / topo do app — controlado
  // pelo Painel Master (BR-FAQ-010).
  @Column({ default: false }) destaque: boolean;
  @Column({ default: 0 }) ordem: number;

  @Column({ type: 'jsonb', default: [] }) imagens: string[];
  @Column({ name: 'video_url', nullable: true }) videoUrl: string | null;
  @Column({ type: 'jsonb', default: [] }) anexos: HelpArticleAnexo[];

  @Column({ nullable: true }) autor: string | null;

  // Incrementado a cada GET de detalhe pelo app motorista (BR-FAQ-011) — sem
  // tabela de log por visualização, não há uso real hoje pra granularidade
  // por-evento (ver comentário da migration).
  @Column({ name: 'visualizacoes_count', default: 0 }) visualizacoesCount: number;
  @Column({ name: 'util_count', default: 0 }) utilCount: number;
  @Column({ name: 'nao_util_count', default: 0 }) naoUtilCount: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
