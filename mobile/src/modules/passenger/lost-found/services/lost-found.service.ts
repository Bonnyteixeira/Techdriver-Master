import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface LostItemCategory {
  id: string;
  nome: string;
}

export type LostItemStage =
  | 'ABERTO' | 'EM_ANALISE' | 'MOTORISTA_NOTIFICADO' | 'OBJETO_ENCONTRADO'
  | 'EM_DEVOLUCAO' | 'CONCLUIDO' | 'ENCERRADO';
export type LostItemDriverResponse = 'PENDENTE' | 'OBJETO_ENCONTRADO' | 'NAO_LOCALIZADO';
export type LostItemDeliveryMethod = 'RETIRADA' | 'ENTREGA';
export type TicketStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';

// Rótulos da etapa do objeto perdido — as 7 fases pedidas (Aberto/Em
// análise/Motorista notificado/Objeto encontrado/Em devolução/
// Concluído/Encerrado), usadas na timeline da tela de detalhe.
export const STAGE_LABEL: Record<LostItemStage, string> = {
  ABERTO: 'Aberto',
  EM_ANALISE: 'Em análise',
  MOTORISTA_NOTIFICADO: 'Motorista notificado',
  OBJETO_ENCONTRADO: 'Objeto encontrado',
  EM_DEVOLUCAO: 'Em devolução',
  CONCLUIDO: 'Concluído',
  ENCERRADO: 'Encerrado',
};

export const STAGE_ORDER: LostItemStage[] = [
  'ABERTO', 'EM_ANALISE', 'MOTORISTA_NOTIFICADO', 'OBJETO_ENCONTRADO', 'EM_DEVOLUCAO', 'CONCLUIDO',
];

export interface LostItem {
  id: string;
  protocolo: string;
  subject: string;
  description: string;
  subcategoria: string | null;
  status: TicketStatus;
  lostItemStage: LostItemStage | null;
  lostItemDriverResponse: LostItemDriverResponse | null;
  lostItemDeliveryMethod: LostItemDeliveryMethod | null;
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

// Objetos Perdidos — App Passageiro (mesmo motor de tickets de Reclamações,
// tipo=OBJETO_PERDIDO — ver backend/src/support/support-passenger.controller.ts,
// nunca um módulo paralelo).
export const lostFoundService = {
  async listCategories(): Promise<LostItemCategory[]> {
    const { data } = await api.get(Endpoints.PASSENGER_LOST_ITEM_CATEGORIES);
    return data.data ?? [];
  },

  async list(): Promise<LostItem[]> {
    const { data } = await api.get(Endpoints.PASSENGER_LOST_ITEMS);
    return data.data ?? [];
  },

  async create(payload: { categoriaId: string; corridaId: string; descricao: string; anexos?: string[] }): Promise<LostItem> {
    const { data } = await api.post(Endpoints.PASSENGER_LOST_ITEMS, payload);
    return data.data;
  },

  // `taxaEntregaCents` — taxa de devolução vigente da franquia (F7-09), só
  // para exibir antes da escolha; quem grava no protocolo é o servidor.
  async getDetail(id: string): Promise<{ ticket: LostItem; messages: LostItemMessage[]; taxaEntregaCents?: number }> {
    const { data } = await api.get(Endpoints.PASSENGER_LOST_ITEM_BY_ID(id));
    return data.data;
  },

  async addMessage(id: string, content: string, attachmentUrl?: string): Promise<LostItemMessage> {
    const { data } = await api.post(Endpoints.PASSENGER_LOST_ITEM_MESSAGES(id), { content, attachmentUrl });
    return data.data;
  },

  async chooseDelivery(id: string, metodo: LostItemDeliveryMethod): Promise<LostItem> {
    const { data } = await api.patch(Endpoints.PASSENGER_LOST_ITEM_DELIVERY(id), { metodo });
    return data.data;
  },
};
