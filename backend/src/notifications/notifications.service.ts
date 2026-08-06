import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification, NotificationChannel } from './entities/notification.entity';
import { FcmService } from './fcm.service';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    private readonly fcm: FcmService,
  ) {}

  async create(userId: string, tenantId: string, title: string, body: string, channel = NotificationChannel.IN_APP, referenceId?: string, referenceType?: string): Promise<Notification> {
    const notification = this.repo.create({ userId, tenantId, title, body, channel, referenceId, referenceType });
    return this.repo.save(notification);
  }

  async sendPush(userId: string, tenantId: string, title: string, body: string, fcmToken?: string, data?: Record<string, string>): Promise<void> {
    await this.create(userId, tenantId, title, body, NotificationChannel.PUSH);
    if (fcmToken) {
      await this.fcm.sendToToken(tenantId, fcmToken, title, body, data);
    }
  }

  // Split 2 — Card de Oferta de Corrida: disparado por CorridasService.create()
  // pra cada motorista convocado pelo DispatchService.resolve(). `driverFcmToken`
  // opcional de propósito — nem todo motorista tem token FCM ainda (mobile
  // recém-ligado ao backend real); a notificação in-app sempre é criada
  // (ver sendPush), o push é só um bônus quando o token existe.
  async notifyNewRide(driverFcmToken: string | undefined, driverId: string, tenantId: string, rideId: string, origin: string): Promise<void> {
    await this.sendPush(driverId, tenantId, 'Nova Solicitação de Corrida', 'Você recebeu uma nova solicitação.', driverFcmToken, { rideId, type: 'NEW_RIDE', origin });
  }

  async notifyRideAccepted(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string, driverName: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Motorista Encontrado!', `${driverName} aceitou sua corrida`, passengerFcmToken, { rideId, type: 'RIDE_ACCEPTED' });
  }

  async notifyDriverArrived(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Motorista Chegou!', 'Seu motorista está aguardando', passengerFcmToken, { rideId, type: 'DRIVER_ARRIVED' });
  }

  async notifyRideStarted(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Corrida Iniciada', 'Boa viagem!', passengerFcmToken, { rideId, type: 'RIDE_STARTED' });
  }

  async notifyRideFinished(passengerFcmToken: string, passengerId: string, tenantId: string, rideId: string, value: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Corrida Finalizada', `Total: R$ ${value}`, passengerFcmToken, { rideId, type: 'RIDE_FINISHED' });
  }

  async notifyRideCancelled(fcmToken: string, userId: string, tenantId: string, rideId: string, cancelledBy: string): Promise<void> {
    await this.sendPush(userId, tenantId, 'Corrida Cancelada', `Cancelada por: ${cancelledBy}`, fcmToken, { rideId, type: 'RIDE_CANCELLED' });
  }

  async notifyPaymentApproved(passengerFcmToken: string, passengerId: string, tenantId: string, value: string): Promise<void> {
    await this.sendPush(passengerId, tenantId, 'Pagamento Aprovado', `R$ ${value} processado com sucesso`, passengerFcmToken, { type: 'PAYMENT_APPROVED' });
  }

  async notifyEarnings(driverFcmToken: string, driverId: string, tenantId: string, value: string): Promise<void> {
    await this.sendPush(driverId, tenantId, 'Corrida Concluída', `Você ganhou R$ ${value}`, driverFcmToken, { type: 'EARNINGS' });
  }

  // tenantId ausente = usuário global (MASTER_ADMIN/SUPER_ADMIN, sem tenant próprio) —
  // nesse caso o filtro por user_id já é suficiente; forçar um tenant_id inexistente
  // quebraria a query (a coluna é UUID, não aceita um valor sentinela como string).
  async findAll(userId: string, tenantId?: string | null, page = 1, limit = 30) {
    const q = this.repo.createQueryBuilder('n')
      .where('n.user_id = :userId', { userId })
      .orderBy('n.created_at', 'DESC');
    if (tenantId) q.andWhere('n.tenant_id = :tenantId', { tenantId });

    const total = await q.getCount();
    const unread = await this.repo.count({ where: { userId, ...(tenantId ? { tenantId } : {}), isRead: false } });
    const data = await q.skip((page - 1) * limit).take(limit).getMany();
    return { data, meta: { total, unread, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async markAsRead(id: string, userId: string): Promise<Notification> {
    const notification = await this.repo.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notificação não encontrada');
    await this.repo.update(id, { isRead: true, readAt: new Date() });
    return this.repo.findOne({ where: { id } });
  }

  async markAllAsRead(userId: string, tenantId?: string | null): Promise<void> {
    await this.repo.update({ userId, ...(tenantId ? { tenantId } : {}), isRead: false }, { isRead: true, readAt: new Date() });
  }
}
