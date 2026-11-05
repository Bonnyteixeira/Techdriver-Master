import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import type { PaginaMeta } from '@modules/shared/lost-found/lostFound.utils';

export type LostItemStage =
  | 'ABERTO' | 'EM_ANALISE' | 'MOTORISTA_NOTIFICADO' | 'OBJETO_ENCONTRADO'
  | 'EM_DEVOLUCAO' | 'CONCLUIDO' | 'ENCERRADO';
export type LostItemDriverResponse = 'PENDENTE' | 'OBJETO_ENCONTRADO' | 'NAO_LOCALIZADO';
export type TicketStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';

export const STAGE_LABEL: Record<LostItemStage, string> = {
  ABERTO: 'Aberto',
  EM_ANALISE: 'Em análise',
  MOTORISTA_NOTIFICADO: 'Aguardando sua resposta',
  OBJETO_ENCONTRADO: 'Objeto encontrado',
  EM_DEVOLUCAO: 'Em devolução',
  CONCLUIDO: 'Concluído',
  ENCERRADO: 'Encerrado',
};

export interface LostItem {
  id: string;
  protocolo: string;
  subject: string;
  description: string;
  subcategoria: string | null;
  status: TicketStatus;
  lostItemStage: LostItemStage | null;
  lostItemDriverResponse: LostItemDriverResponse | null;
  lostItemDeliveryMethod: 'RETIRADA' | 'ENTREGA' | null;
  lostItemDeliveryFeeCents: number | null;
  anexos: string[];
  relacionadoTipo: 'MOTORISTA' | 'PASSAGEIRO' | 'CORRIDA' | 'FRANQUIA' | 'FUNCIONARIO' | 'MODULO' | null;
  relacionadoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LostItemMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

// Objetos Perdidos — App Motorista (notificação quando um passageiro reporta
// algo esquecido numa corrida deste motorista — ver
// backend/src/support/support-driver.controller.ts, mesmo motor de tickets
// de Reclamações).
export const lostFoundService = {
  async list(): Promise<LostItem[]> {
    const { data } = await api.get(Endpoints.DRIVER_LOST_ITEMS);
    return data.data ?? [];
  },

  // F7-09 — consulta paginada (o servidor devolve a página em `meta`).
  async listPage(page: number): Promise<{ items: LostItem[]; meta: PaginaMeta | null }> {
    const { data } = await api.get(Endpoints.DRIVER_LOST_ITEMS, { params: { page } });
    return { items: data.data ?? [], meta: data.meta ?? null };
  },

  async getDetail(id: string): Promise<{ ticket: LostItem; messages: LostItemMessage[] }> {
    const { data } = await api.get(Endpoints.DRIVER_LOST_ITEM_BY_ID(id));
    return data.data;
  },

  async respond(id: string, resposta: 'OBJETO_ENCONTRADO' | 'NAO_LOCALIZADO'): Promise<LostItem> {
    const { data } = await api.patch(Endpoints.DRIVER_LOST_ITEM_RESPOND(id), { resposta });
    return data.data;
  },

  async addMessage(id: string, content: string, attachmentUrl?: string): Promise<LostItemMessage> {
    const { data } = await api.post(Endpoints.DRIVER_LOST_ITEM_MESSAGES(id), { content, attachmentUrl });
    return data.data;
  },
};
