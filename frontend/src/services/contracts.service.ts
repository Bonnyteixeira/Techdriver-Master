import api from './api';

export type ContractType = 'FRANQUIA' | 'WHITE_LABEL' | 'PARCERIA';
export type ContractStatus = 'RASCUNHO' | 'PENDENTE_ASSINATURA' | 'ATIVO' | 'VENCIDO' | 'CANCELADO' | 'RENOVADO';

export interface Contract {
  id: string;
  tenantId?: string;
  contractType: ContractType;
  partyName: string;
  partyDocument?: string;
  partyEmail?: string;
  title: string;
  description?: string;
  fileUrl?: string;
  signedAt?: string;
  startsAt?: string;
  expiresAt?: string;
  monthlyValue: number;
  royaltyPercent: number;
  status: ContractStatus;
  version: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export const contractsService = {
  async list(filters?: { tenantId?: string; status?: ContractStatus; contractType?: ContractType }): Promise<Contract[]> {
    const { data } = await api.get('/contracts', { params: filters });
    return data.data ?? [];
  },

  async get(id: string): Promise<Contract> {
    const { data } = await api.get(`/contracts/${id}`);
    return data.data;
  },

  async create(payload: Partial<Contract>): Promise<Contract> {
    const { data } = await api.post('/contracts', payload);
    return data.data;
  },

  async update(id: string, payload: Partial<Contract>): Promise<Contract> {
    const { data } = await api.patch(`/contracts/${id}`, payload);
    return data.data;
  },

  async sign(id: string): Promise<Contract> {
    const { data } = await api.patch(`/contracts/${id}/sign`);
    return data.data;
  },

  async renew(id: string, expiresAt: string): Promise<Contract> {
    const { data } = await api.post(`/contracts/${id}/renew`, { expiresAt });
    return data.data;
  },

  async getExpiring(daysAhead = 30): Promise<Contract[]> {
    const { data } = await api.get('/contracts/expiring', { params: { daysAhead } });
    return data.data ?? [];
  },
};
