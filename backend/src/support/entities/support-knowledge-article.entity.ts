import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum KnowledgeCategoria {
  MOTORISTAS = 'MOTORISTAS',
  PASSAGEIROS = 'PASSAGEIROS',
  FRANQUIAS = 'FRANQUIAS',
  FINANCEIRO = 'FINANCEIRO',
  PAGAMENTOS = 'PAGAMENTOS',
  APLICATIVO = 'APLICATIVO',
  INTEGRACOES = 'INTEGRACOES',
}

export enum KnowledgeStatus {
  RASCUNHO = 'RASCUNHO',
  PUBLICADO = 'PUBLICADO',
  ARQUIVADO = 'ARQUIVADO',
}

// Base de Conhecimento interna da equipe de suporte (não confundir com
// backend/src/help-articles, que é a Central de Ajuda consumida pelo app do
// motorista). tenantId nulo = artigo de rede inteira, visível a toda franquia
// (mesmo padrão de complaint_categories/lost_item_categories).
@Entity('support_knowledge_articles')
export class SupportKnowledgeArticle {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() titulo: string;
  @Column({ type: 'enum', enum: KnowledgeCategoria }) categoria: KnowledgeCategoria;
  @Column({ type: 'text' }) conteudo: string;
  @Column({ type: 'jsonb', default: [] }) tags: string[];
  @Column({ type: 'enum', enum: KnowledgeStatus, default: KnowledgeStatus.RASCUNHO }) status: KnowledgeStatus;
  @Column({ nullable: true }) autor: string;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
