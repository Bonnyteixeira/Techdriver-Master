import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum NotificationChannel {
  PUSH = 'PUSH',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  IN_APP = 'IN_APP',
}

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'enum', enum: NotificationChannel, default: NotificationChannel.IN_APP })
  channel: NotificationChannel;

  @Column({ name: 'is_read', default: false })
  isRead: boolean;

  @Column({ name: 'read_at', nullable: true })
  readAt: Date;

  @Column({ name: 'reference_id', nullable: true })
  referenceId: string;

  @Column({ name: 'reference_type', nullable: true })
  referenceType: string;

  // Quem mandou — só campanhas (notification-campaigns) gravam um valor real
  // ('TechDriver Matriz' ou 'TechDriver <franquia>'); notificações de sistema
  // (ride/pagamento/documento) ficam null e caem no fallback 'Sistema
  // TechDriver' aplicado em NotificationsService.findAll/findOne.
  @Column({ name: 'sender_name', nullable: true })
  senderName: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
