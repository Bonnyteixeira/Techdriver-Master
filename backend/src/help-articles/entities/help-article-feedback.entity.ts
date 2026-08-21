import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('help_article_feedback')
export class HelpArticleFeedback {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'article_id', type: 'uuid' }) articleId: string;
  @Column({ name: 'motorista_id', type: 'uuid' }) motoristaId: string;
  @Column() util: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
