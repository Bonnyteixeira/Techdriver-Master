import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification, NotificationChannel } from './entities/notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
  ) {}

  async create(userId: string, tenantId: string, title: string, body: string, channel = NotificationChannel.IN_APP, referenceId?: string, referenceType?: string): Promise<Notification> {
    const notification = this.repo.create({ userId, tenantId, title, body, channel, referenceId, referenceType });
    return this.repo.save(notification);
  }

  async findAll(userId: string, tenantId: string, page = 1, limit = 30) {
    const q = this.repo.createQueryBuilder('n')
      .where('n.user_id = :userId', { userId })
      .andWhere('n.tenant_id = :tenantId', { tenantId })
      .orderBy('n.created_at', 'DESC');
    const total = await q.getCount();
    const unread = await this.repo.count({ where: { userId, tenantId, isRead: false } });
    const data = await q.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, unread, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async markAsRead(id: string, userId: string): Promise<Notification> {
    const notification = await this.repo.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notificação não encontrada');
    await this.repo.update(id, { isRead: true, readAt: new Date() });
    return this.repo.findOne({ where: { id } });
  }

  async markAllAsRead(userId: string, tenantId: string): Promise<void> {
    await this.repo.update({ userId, tenantId, isRead: false }, { isRead: true, readAt: new Date() });
  }
}
