import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface RawNotification {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  referenceType: string | null;
  senderName: string | null;
  createdAt: string;
}

export interface NotificationsListMeta {
  total: number;
  unread: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const notificationsService = {
  async list(params: { page?: number; limit?: number } = {}): Promise<{ data: RawNotification[]; meta: NotificationsListMeta }> {
    const { data } = await api.get(Endpoints.NOTIFICATIONS, { params: { page: params.page ?? 1, limit: params.limit ?? 50 } });
    return data as { data: RawNotification[]; meta: NotificationsListMeta };
  },

  // Abertura da tela de detalhe a partir de um toque em push com o app frio
  // (sem params de navegação — só o id do payload da notificação).
  async getById(id: string): Promise<RawNotification> {
    const { data } = await api.get(Endpoints.NOTIFICATION_BY_ID(id));
    return data.data as RawNotification;
  },

  async markRead(id: string): Promise<void> {
    await api.post(Endpoints.NOTIFICATION_READ(id));
  },

  async markAllRead(): Promise<void> {
    await api.post(Endpoints.NOTIFICATIONS_READ_ALL);
  },

  async deleteOne(id: string): Promise<void> {
    await api.delete(Endpoints.NOTIFICATION_DELETE(id));
  },

  async deleteRead(): Promise<void> {
    await api.delete(Endpoints.NOTIFICATIONS_DELETE_READ);
  },

  // Token nativo do dispositivo (Notifications.getDevicePushTokenAsync,
  // ver usePushNotifications.ts) — grava em Motorista.fcmToken pra
  // fcm.service.ts conseguir entregar push de verdade.
  async registerPushToken(fcmToken: string): Promise<void> {
    await api.post(Endpoints.PUSH_TOKEN, { fcmToken });
  },
};
