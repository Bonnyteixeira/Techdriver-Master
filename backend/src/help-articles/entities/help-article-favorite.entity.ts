import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('help_article_favorites')
export class HelpArticleFavorite {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'article_id', type: 'uuid' }) articleId: string;
  @Column({ name: 'motorista_id', type: 'uuid' }) motoristaId: string;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
