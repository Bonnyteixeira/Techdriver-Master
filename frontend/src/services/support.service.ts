import api from './api';

export type TicketCategory = 'OPERACIONAL' | 'FINANCEIRO' | 'TECNICO' | 'JURIDICO' | 'MARKETING' | 'OUTRO';
export type TicketPriority = 'BAIXA' | 'MEDIA' | 'ALTA' | 'URGENTE' | 'CRITICA';
export type TicketStatus = 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';
export type TicketTipo = 'CHAMADO' | 'SOLICITACAO' | 'INCIDENTE' | 'OBJETO_PERDIDO';
export type IncidentStage = 'ABERTO' | 'INVESTIGANDO' | 'CORRIGINDO' | 'MONITORANDO' | 'RESOLVIDO';
export type LostItemStage = 'ABERTO' | 'EM_ANALISE' | 'MOTORISTA_NOTIFICADO' | 'OBJETO_ENCONTRADO' | 'EM_DEVOLUCAO' | 'CONCLUIDO' | 'ENCERRADO';
export type LostItemDriverResponse = 'PENDENTE' | 'OBJETO_ENCONTRADO' | 'NAO_LOCALIZADO';
export type LostItemDeliveryMethod = 'RETIRADA' | 'ENTREGA';
export type RelacionadoTipo = 'MOTORISTA' | 'PASSAGEIRO' | 'CORRIDA' | 'FRANQUIA' | 'FUNCIONARIO' | 'MODULO';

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
  tipo: TicketTipo;
  protocolo?: string;
  subcategoria?: string;
  relacionadoTipo?: RelacionadoTipo | null;
  relacionadoId?: string;
  incidentStage?: IncidentStage | null;
  lostItemStage?: LostItemStage | null;
  lostItemDriverResponse?: LostItemDriverResponse | null;
  lostItemDeliveryMethod?: LostItemDeliveryMethod | null;
  lostItemDeliveryFeeCents?: number | null;
  satisfactionRating?: number | null;
  satisfactionComment?: string;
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
  async list(filters?: { tenantId?: string; status?: TicketStatus; priority?: TicketPriority; category?: TicketCategory; tipo?: TicketTipo }): Promise<SupportTicket[]> {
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

  async create(payload: {
    subject: string; description: string; category?: TicketCategory; priority?: TicketPriority; tenantId?: string;
    tipo?: TicketTipo; subcategoria?: string; relacionadoTipo?: RelacionadoTipo; relacionadoId?: string;
  }): Promise<SupportTicket> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post('/support/tickets', body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },

  async addMessage(ticketId: string, content: string, isInternal = false, attachmentUrl?: string): Promise<TicketMessage> {
    const { data } = await api.post(`/support/tickets/${ticketId}/messages`, { content, isInternal, attachmentUrl });
    return data.data;
  },

  async assign(ticketId: string, assignedTo: string): Promise<SupportTicket> {
    const { data } = await api.patch(`/support/tickets/${ticketId}/assign`, { assignedTo });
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

  async reopen(ticketId: string): Promise<SupportTicket> {
    const { data } = await api.patch(`/support/tickets/${ticketId}/reopen`);
    return data.data;
  },

  async rate(ticketId: string, rating: number, comment?: string): Promise<SupportTicket> {
    const { data } = await api.patch(`/support/tickets/${ticketId}/rate`, { rating, comment });
    return data.data;
  },

  async updateIncidentStage(ticketId: string, stage: IncidentStage): Promise<SupportTicket> {
    const { data } = await api.patch(`/support/tickets/${ticketId}/incident-stage`, { stage });
    return data.data;
  },
};

/* ─── Categorias de Reclamação (tela "Fazer uma Reclamação", app motorista) ─ */

export interface ComplaintCategory {
  id: string;
  tenantId: string | null;
  nome: string;
  ticketCategory: TicketCategory;
  ativo: boolean;
  ordem: number;
  createdAt: string;
  updatedAt: string;
}

export const complaintCategoriesService = {
  async list(tenantId?: string | null): Promise<ComplaintCategory[]> {
    const { data } = await api.get('/support/complaint-categories', tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async create(payload: { nome: string; ticketCategory: TicketCategory; ordem?: number }, tenantId?: string | null): Promise<ComplaintCategory> {
    const { data } = await api.post('/support/complaint-categories', payload, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async update(id: string, payload: Partial<Pick<ComplaintCategory, 'nome' | 'ticketCategory' | 'ativo' | 'ordem'>>): Promise<ComplaintCategory> {
    const { data } = await api.patch(`/support/complaint-categories/${id}`, payload);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/support/complaint-categories/${id}`);
  },
};

/* ─── Categorias de Objeto Perdido (tela "Objetos Perdidos", app passageiro) ─ */

export interface LostItemCategory {
  id: string;
  tenantId: string | null;
  nome: string;
  ativo: boolean;
  ordem: number;
  createdAt: string;
  updatedAt: string;
}

export const lostItemCategoriesService = {
  async list(tenantId?: string | null): Promise<LostItemCategory[]> {
    const { data } = await api.get('/support/lost-item-categories', tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async create(payload: { nome: string; ordem?: number }, tenantId?: string | null): Promise<LostItemCategory> {
    const { data } = await api.post('/support/lost-item-categories', payload, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async update(id: string, payload: Partial<Pick<LostItemCategory, 'nome' | 'ativo' | 'ordem'>>): Promise<LostItemCategory> {
    const { data } = await api.patch(`/support/lost-item-categories/${id}`, payload);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/support/lost-item-categories/${id}`);
  },
};
