import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface ComplaintCategory {
  id: string;
  nome: string;
}

export type ComplaintPriority = 'BAIXA' | 'MEDIA' | 'ALTA' | 'URGENTE' | 'CRITICA';
export type ComplaintStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';

// Rótulos pedidos pra Central de Reclamações do passageiro — mesmos 5
// status reais de TicketStatus (backend/src/support/entities/
// support-ticket.entity.ts), só o texto muda (o app motorista usa outra
// nomenclatura pro mesmo enum, ver driver/complaints/services).
export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  ABERTO: 'Aberta',
  EM_ATENDIMENTO: 'Em análise',
  AGUARDANDO_CLIENTE: 'Respondida',
  RESOLVIDO: 'Concluída',
  FECHADO: 'Encerrada',
};

export const PRIORITY_LABEL: Record<'BAIXA' | 'MEDIA' | 'ALTA', string> = {
  BAIXA: 'Baixa',
  MEDIA: 'Média',
  ALTA: 'Alta',
};

export interface Complaint {
  id: string;
  protocolo: string;
  subject: string;
  description: string;
  subcategoria: string | null;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  anexos: string[];
  resolutionNotes: string | null;
  relacionadoTipo: 'MOTORISTA' | 'PASSAGEIRO' | 'CORRIDA' | 'FRANQUIA' | 'FUNCIONARIO' | 'MODULO' | null;
  relacionadoId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

// Reclamação — App Passageiro (mesmo motor de tickets do App Motorista e da
// Central de Atendimento do Painel Master, ver
// backend/src/support/support-passenger.controller.ts — nunca um módulo
// paralelo, só uma nova aba do que já existe).
export const complaintsService = {
  async listCategories(): Promise<ComplaintCategory[]> {
    const { data } = await api.get(Endpoints.PASSENGER_COMPLAINT_CATEGORIES);
    return data.data ?? [];
  },

  async list(): Promise<Complaint[]> {
    const { data } = await api.get(Endpoints.PASSENGER_COMPLAINTS);
    return data.data ?? [];
  },

  async create(payload: {
    categoriaId: string; assunto: string; descricao: string;
    prioridade?: 'BAIXA' | 'MEDIA' | 'ALTA'; anexos?: string[]; corridaId?: string;
  }): Promise<Complaint> {
    const { data } = await api.post(Endpoints.PASSENGER_COMPLAINTS, payload);
    return data.data;
  },

  async getDetail(id: string): Promise<{ ticket: Complaint; messages: ComplaintMessage[] }> {
    const { data } = await api.get(Endpoints.PASSENGER_COMPLAINT_BY_ID(id));
    return data.data;
  },

  async addMessage(id: string, content: string, attachmentUrl?: string): Promise<ComplaintMessage> {
    const { data } = await api.post(Endpoints.PASSENGER_COMPLAINT_MESSAGES(id), { content, attachmentUrl });
    return data.data;
  },
};
