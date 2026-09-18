import api from './api';

export type LgpdRequestType = 'CONFIRMACAO' | 'ACESSO' | 'CORRECAO' | 'PORTABILIDADE' | 'REVOGACAO' | 'EXCLUSAO' | 'INFORMACOES';
export type LgpdRequestStatus = 'PENDENTE' | 'EM_ANDAMENTO' | 'APROVADO' | 'CONCLUIDO' | 'RECUSADO';

export const LGPD_REQUEST_TYPES: { value: LgpdRequestType; label: string }[] = [
  { value: 'CONFIRMACAO', label: 'Confirmação de Tratamento' },
  { value: 'ACESSO', label: 'Acesso aos Dados' },
  { value: 'CORRECAO', label: 'Correção de Dados' },
  { value: 'PORTABILIDADE', label: 'Portabilidade' },
  { value: 'REVOGACAO', label: 'Revogação de Consentimento' },
  { value: 'EXCLUSAO', label: 'Exclusão (Anonimização)' },
  { value: 'INFORMACOES', label: 'Informações sobre Compartilhamento' },
];

export interface LgpdRequest {
  id: string;
  userId: string;
  tenantId: string | null;
  requestType: LgpdRequestType;
  status: LgpdRequestStatus;
  description: string | null;
  responseNotes: string | null;
  respondedAt: string | null;
  ip: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export const lgpdService = {
  async listar(tenantId?: string, page = 1, limit = 20): Promise<PaginatedResponse<LgpdRequest>> {
    const { data } = await api.get('/lgpd/requests', { params: { tenantId, page, limit } });
    return data as PaginatedResponse<LgpdRequest>;
  },

  async criar(payload: { userId: string; tenantId?: string; requestType: LgpdRequestType; description?: string }): Promise<LgpdRequest> {
    const { data } = await api.post('/lgpd/requests', payload);
    return data.data as LgpdRequest;
  },

  async atualizarStatus(id: string, status?: LgpdRequestStatus, responseNotes?: string): Promise<LgpdRequest> {
    const { data } = await api.patch(`/lgpd/requests/${id}`, { status, responseNotes });
    return data.data as LgpdRequest;
  },

  async exportar(id: string): Promise<Record<string, unknown>> {
    const { data } = await api.post(`/lgpd/requests/${id}/export`);
    return data.data;
  },

  async anonimizar(id: string): Promise<LgpdRequest> {
    const { data } = await api.post(`/lgpd/requests/${id}/anonymize`);
    return data.data as LgpdRequest;
  },
};
