import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { ConversationMember } from './conversation-member.entity';
import { Message } from './message.entity';

export enum ConversationType {
  DIRECT = 'DIRECT',
  GROUP = 'GROUP',
  SUPPORT = 'SUPPORT',
}

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'enum', enum: ConversationType, default: ConversationType.DIRECT }) type: ConversationType;
  @Column({ nullable: true }) name: string;
  @Column({ name: 'avatar_url', nullable: true }) avatarUrl: string;
  @Column({ nullable: true }) description: string;
  @Column({ name: 'tenant_id', nullable: true }) tenantId: string;
  @Column({ name: 'created_by' }) createdBy: string;
  @Column({ name: 'last_message_at', nullable: true }) lastMessageAt: Date;
  @Column({ name: 'last_message_preview', nullable: true }) lastMessagePreview: string;
  @Column({ name: 'is_archived', default: false }) isArchived: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;

  @OneToMany(() => ConversationMember, m => m.conversation) members: ConversationMember[];
  @OneToMany(() => Message, m => m.conversation) messages: Message[];
}
