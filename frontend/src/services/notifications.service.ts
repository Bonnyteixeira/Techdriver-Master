import api from "./api";

export type NotificationChannel = "PUSH" | "EMAIL" | "SMS" | "IN_APP";

export interface Notification {
  id: string;
  userId: string;
  tenantId: string;
  title: string;
  body: string;
  channel: NotificationChannel;
  isRead: boolean;
  readAt: string | null;
  referenceId: string | null;
  referenceType: string | null;
  createdAt: string;
}

export async function listarNotificacoes(params?: {
  page?: number;
  limit?: number;
}): Promise<{ data: Notification[]; meta: { total: number; unread: number } }> {
  const { data } = await api.get("/notifications", { params });
  return data;
}

export async function marcarComoLida(id: string): Promise<Notification> {
  const { data } = await api.patch(`/notifications/${id}/read`);
  return data.data as Notification;
}

export async function marcarTodasComoLidas(): Promise<void> {
  await api.patch("/notifications/read-all");
}

export const notificacoesService = {};
