import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Conversation } from './conversation.entity';

export enum MemberRole { ADMIN = 'ADMIN', MEMBER = 'MEMBER' }

@Entity('conversation_members')
export class ConversationMember {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'conversation_id' }) conversationId: string;
  @Column({ name: 'user_id' }) userId: string;
  @Column({ type: 'enum', enum: MemberRole, default: MemberRole.MEMBER }) role: MemberRole;
  @Column({ name: 'last_read_at', nullable: true }) lastReadAt: Date;
  @Column({ name: 'is_muted', default: false }) isMuted: boolean;
  @CreateDateColumn({ name: 'joined_at' }) joinedAt: Date;

  @ManyToOne(() => Conversation, c => c.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation: Conversation;
}
