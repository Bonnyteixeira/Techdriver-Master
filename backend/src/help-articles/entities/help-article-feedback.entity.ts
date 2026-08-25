import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('help_article_feedback')
export class HelpArticleFeedback {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'article_id', type: 'uuid' }) articleId: string;
  // Exatamente um dos dois é preenchido — nunca os dois, nunca nenhum (ver
  // migration AddPassageiroIdToHelpArticleInteractions1700000095000).
  @Column({ name: 'motorista_id', type: 'uuid', nullable: true }) motoristaId: string | null;
  @Column({ name: 'passageiro_id', type: 'uuid', nullable: true }) passageiroId: string | null;
  @Column() util: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
