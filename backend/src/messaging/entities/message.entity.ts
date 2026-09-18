import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Conversation } from './conversation.entity';

export enum MessageType { TEXT = 'TEXT', IMAGE = 'IMAGE', FILE = 'FILE', SYSTEM = 'SYSTEM' }

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'conversation_id' }) conversationId: string;
  @Column({ name: 'sender_id' }) senderId: string;
  @Column({ type: 'text' }) content: string;
  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT }) type: MessageType;
  @Column({ name: 'file_url', nullable: true }) fileUrl: string;
  @Column({ name: 'file_name', nullable: true }) fileName: string;
  // Gate 8 (2026-09) — Storage Corporativo: onde o anexo de fato vive. NULL
  // em toda linha anterior a esta migration = tratado como "local" (o dado
  // está embutido no próprio file_url, como sempre foi) — ver StorageService.
  @Column({ name: 'storage_provider', nullable: true }) storageProvider: 'local' | 's3' | null;
  @Column({ name: 'storage_key', nullable: true }) storageKey: string | null;
  @Column({ name: 'reply_to_id', nullable: true }) replyToId: string;
  @Column({ name: 'is_edited', default: false }) isEdited: boolean;
  @Column({ name: 'edited_at', nullable: true }) editedAt: Date;
  @Column({ name: 'deleted_at', nullable: true }) deletedAt: Date;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;

  @ManyToOne(() => Conversation, c => c.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation: Conversation;

  // populated from JOIN in service
  senderName?: string;
  senderAvatar?: string;
  senderRole?: string;
  senderTenantId?: string | null;
}
