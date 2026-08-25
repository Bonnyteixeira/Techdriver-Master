import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('help_article_favorites')
export class HelpArticleFavorite {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'article_id', type: 'uuid' }) articleId: string;
  // Exatamente um dos dois é preenchido — nunca os dois, nunca nenhum (ver
  // migration AddPassageiroIdToHelpArticleInteractions1700000095000).
  @Column({ name: 'motorista_id', type: 'uuid', nullable: true }) motoristaId: string | null;
  @Column({ name: 'passageiro_id', type: 'uuid', nullable: true }) passageiroId: string | null;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
