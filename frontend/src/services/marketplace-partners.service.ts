import api from './api';

export type PartnerCategory =
  | 'OFICINA' | 'LAVA_RAPIDO' | 'SEGURADORA' | 'RASTREADOR' | 'PECAS_AUTOMOTIVAS' | 'BENEFICIOS_MOTORISTA'
  | 'CONVENIO' | 'SEGUROS' | 'EDUCACAO' | 'BENEFICIOS' | 'GERAL' | 'OUTRO';

export type PartnerStatus = 'PENDENTE' | 'ATIVO' | 'SUSPENSO' | 'ENCERRADO';

export type BeneficioOferecido = 'DESCONTO' | 'CASHBACK' | 'CONVENIO' | 'FIDELIDADE' | 'EXCLUSIVO';

export interface MarketplacePartner {
  id: string;
  tenantId: string;
  name: string;
  category: PartnerCategory;
  status: PartnerStatus;
  contactEmail: string;
  contactPhone?: string;
  description?: string;
  websiteUrl?: string;
  cnpj?: string;
  razaoSocial?: string;
  inscricaoEstadual?: string;
  responsavel?: string;
  ddd?: string;
  whatsapp?: string;
  cep?: string;
  endereco?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  beneficios?: BeneficioOferecido[];
  createdAt: string;
  updatedAt: string;
}

export interface PartnersMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PartnersListResult {
  data: MarketplacePartner[];
  meta: PartnersMeta;
}

export interface CreatePartnerPayload {
  tenantId?: string;
  name: string;
  category: PartnerCategory;
  contactEmail: string;
  contactPhone?: string;
  description?: string;
  websiteUrl?: string;
  cnpj?: string;
  razaoSocial?: string;
  inscricaoEstadual?: string;
  responsavel?: string;
  ddd?: string;
  whatsapp?: string;
  cep?: string;
  endereco?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  beneficios?: BeneficioOferecido[];
}

export const marketplacePartnersService = {
  async list(params?: { tenantId?: string; category?: PartnerCategory; status?: PartnerStatus; cidade?: string; estado?: string; page?: number; limit?: number }): Promise<PartnersListResult> {
    const { data } = await api.get('/marketplace/partners', { params });
    return { data: data.data, meta: data.meta };
  },

  async get(id: string): Promise<MarketplacePartner> {
    const { data } = await api.get(`/marketplace/partners/${id}`);
    return data.data;
  },

  async create(payload: CreatePartnerPayload): Promise<MarketplacePartner> {
    const { data } = await api.post('/marketplace/partners', payload);
    return data.data;
  },

  async update(id: string, payload: Partial<CreatePartnerPayload> & { status?: PartnerStatus }): Promise<MarketplacePartner> {
    const { data } = await api.patch(`/marketplace/partners/${id}`, payload);
    return data.data;
  },

  async activate(id: string): Promise<MarketplacePartner> {
    const { data } = await api.patch(`/marketplace/partners/${id}/activate`);
    return data.data;
  },

  async suspend(id: string): Promise<MarketplacePartner> {
    const { data } = await api.patch(`/marketplace/partners/${id}/suspend`);
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/marketplace/partners/${id}`);
  },
};
