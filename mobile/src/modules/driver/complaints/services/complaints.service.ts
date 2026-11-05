import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface ComplaintCategory {
  id: string;
  nome: string;
}

export type ComplaintPriority = 'BAIXA' | 'MEDIA' | 'ALTA' | 'URGENTE' | 'CRITICA';
export type ComplaintStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  ABERTO: 'Recebida',
  EM_ATENDIMENTO: 'Em análise',
  AGUARDANDO_CLIENTE: 'Aguardando informações',
  RESOLVIDO: 'Resolvida',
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

export const complaintsService = {
  async listCategories(): Promise<ComplaintCategory[]> {
    const { data } = await api.get(Endpoints.COMPLAINT_CATEGORIES);
    return data.data ?? [];
  },

  async list(): Promise<Complaint[]> {
    const { data } = await api.get(Endpoints.COMPLAINTS);
    return data.data ?? [];
  },

  async create(payload: {
    categoriaId: string; assunto: string; descricao: string;
    prioridade?: 'BAIXA' | 'MEDIA' | 'ALTA'; anexos?: string[];
    // F7-08: corrida relacionada (o servidor confere que é do motorista).
    corridaId?: string;
  }): Promise<Complaint> {
    const { data } = await api.post(Endpoints.COMPLAINTS, payload);
    return data.data;
  },

  async getDetail(id: string): Promise<{ ticket: Complaint; messages: ComplaintMessage[] }> {
    const { data } = await api.get(Endpoints.COMPLAINT_BY_ID(id));
    return data.data;
  },

  async addMessage(id: string, content: string, attachmentUrl?: string): Promise<ComplaintMessage> {
    const { data } = await api.post(Endpoints.COMPLAINT_MESSAGES(id), { content, attachmentUrl });
    return data.data;
  },
};
