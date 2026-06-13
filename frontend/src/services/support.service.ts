import api from './api';

export type TicketCategory = 'OPERACIONAL' | 'FINANCEIRO' | 'TECNICO' | 'JURIDICO' | 'MARKETING' | 'OUTRO';
export type TicketPriority = 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';
export type TicketStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';

export interface SupportTicket {
  id: string;
  tenantId?: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  openedBy: string;
  assignedTo?: string;
  slaDeadline?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  content: string;
  isInternal: boolean;
  attachmentUrl?: string;
  createdAt: string;
}

export interface TicketStats {
  total: number;
  abertos: number;
  emAtendimento: number;
  resolvidos: number;
  criticos: number;
}

export const supportService = {
  async list(filters?: { tenantId?: string; status?: TicketStatus; priority?: TicketPriority; category?: TicketCategory }): Promise<SupportTicket[]> {
    const { data } = await api.get('/support/tickets', { params: filters });
    return data.data ?? [];
  },

  async get(id: string): Promise<SupportTicket> {
    const { data } = await api.get(`/support/tickets/${id}`);
    return data.data;
  },

  async getStats(tenantId?: string): Promise<TicketStats> {
    const { data } = await api.get('/support/tickets/stats', { params: { tenantId } });
    return data.data;
  },

  async getMessages(ticketId: string): Promise<TicketMessage[]> {
    const { data } = await api.get(`/support/tickets/${ticketId}/messages`);
    return data.data ?? [];
  },

  async create(payload: { subject: string; description: string; category?: TicketCategory; priority?: TicketPriority; tenantId?: string }): Promise<SupportTicket> {
    const { data } = await api.post('/support/tickets', payload);
    return data.data;
  },

  async addMessage(ticketId: string, content: string, isInternal = false): Promise<TicketMessage> {
    const { data } = await api.post(`/support/tickets/${ticketId}/messages`, { content, isInternal });
    return data.data;
  },

  async resolve(ticketId: string, resolutionNotes: string): Promise<SupportTicket> {
    const { data } = await api.patch(`/support/tickets/${ticketId}/resolve`, { resolutionNotes });
    return data.data;
  },

  async close(ticketId: string): Promise<SupportTicket> {
    const { data } = await api.patch(`/support/tickets/${ticketId}/close`);
    return data.data;
  },
};
