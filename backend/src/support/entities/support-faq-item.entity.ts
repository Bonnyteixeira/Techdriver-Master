import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { KnowledgeCategoria } from './support-knowledge-article.entity';

// FAQ interna da equipe de suporte (distinta de help_faq_items, que é a FAQ
// do app do motorista/passageiro em backend/src/help-articles). tenantId nulo
// = pergunta de rede inteira.
@Entity('support_faq_items')
export class SupportFaqItem {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column({ type: 'text' }) pergunta: string;
  @Column({ type: 'text' }) resposta: string;
  @Column({ type: 'enum', enum: KnowledgeCategoria }) categoria: KnowledgeCategoria;
  @Column({ default: 0 }) ordem: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
