import api from './api';

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  type: 'CONTACT' | 'FRANCHISE' | 'WHITE_LABEL' | 'DRIVER' | 'INVESTOR' | 'OTHER';
  status: 'NOVO' | 'EM_CONTATO' | 'QUALIFICADO' | 'CONVERTIDO' | 'PERDIDO';
  message?: string;
  city?: string;
  state?: string;
  capital?: string;
  experience?: string;
  interest?: string;
  source?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeadsPaginated {
  data: Lead[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export async function listarLeads(page = 1, limit = 20, type?: string, status?: string): Promise<LeadsPaginated> {
  const params: Record<string, unknown> = { page, limit };
  if (type) params.type = type;
  if (status) params.status = status;
  const { data } = await api.get('/leads', { params });
  return data;
}

export async function buscarLead(id: string): Promise<Lead> {
  const { data } = await api.get(`/leads/${id}`);
  return data.data;
}

export async function atualizarStatusLead(id: string, status: string, notes?: string): Promise<Lead> {
  const { data } = await api.patch(`/leads/${id}`, { status, notes });
  return data.data;
}

export async function deletarLead(id: string): Promise<void> {
  await api.delete(`/leads/${id}`);
}
