import api from './api';

export type ServiceType = 'PASSENGER' | 'MOTOTAXI' | 'DELIVERY' | 'CORPORATE' | 'SCHEDULED';

export interface ServiceCategory {
  id: string;
  tenantId?: string;
  name: string;
  description?: string;
  serviceType: ServiceType;
  vehicleType?: 'CARRO' | 'MOTO' | 'SUV' | 'VAN' | 'TAXI' | 'UTILITARIO' | 'OUTRO';
  baseFare: number;
  pricePerKm: number;
  pricePerMinute: number;
  minimumFare: number;
  includedDistanceKm?: number;
  includedTimeMinutes?: number;
  iconUrl?: string;
  imageUrl?: string;
  mainImageUrl?: string;
  galleryImages?: string[];
  primaryColor?: string;
  secondaryColor?: string;
  toleranceMinutes?: number;
  waitFeePerMinute?: number;
  maxWaitMinutes?: number;
  cancellationFee?: number;
  freeCancellationMinutes?: number;
  allowsScheduling: boolean;
  allowsIntercity?: boolean;
  allowsInterstate?: boolean;
  requiresManualApproval?: boolean;
  maxWeightKg?: number;
  // RN-077 — null = não informado pela franquia.
  maxPassengers?: number | null;
  maxLuggage?: number | null;
  allowsPets?: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryFareSimulation {
  tarifaBase: number;
  acrescimoPercentual: number;
  taxasAdicionais: number;
  totalServicos: number;
  total: number;
  servicosSolicitados: Array<{ id: string; nome: string }>;
  breakdown: {
    fonte: 'PRICING_RULE' | 'CATEGORY' | 'NONE';
    baseFare: number;
    distanceCharge: number;
    timeCharge: number;
    minimumApplied: boolean;
  };
}

// Colunas NUMERIC/DECIMAL do Postgres chegam como string via node-postgres — normaliza para number.
function normalizeCategory(raw: ServiceCategory): ServiceCategory {
  return {
    ...raw,
    baseFare: Number(raw.baseFare),
    pricePerKm: Number(raw.pricePerKm),
    pricePerMinute: Number(raw.pricePerMinute),
    minimumFare: Number(raw.minimumFare),
    includedDistanceKm: raw.includedDistanceKm != null ? Number(raw.includedDistanceKm) : raw.includedDistanceKm,
    waitFeePerMinute: raw.waitFeePerMinute != null ? Number(raw.waitFeePerMinute) : raw.waitFeePerMinute,
    cancellationFee: raw.cancellationFee != null ? Number(raw.cancellationFee) : raw.cancellationFee,
    maxWeightKg: raw.maxWeightKg != null ? Number(raw.maxWeightKg) : raw.maxWeightKg,
  };
}

export const serviceCategoriesService = {
  async list(tenantId?: string, activeOnly = false, archived = false): Promise<ServiceCategory[]> {
    const { data } = await api.get('/service-categories', { params: { tenantId, activeOnly, archived: archived || undefined } });
    return (data.data ?? []).map(normalizeCategory);
  },

  async restore(id: string): Promise<ServiceCategory> {
    const { data } = await api.patch(`/service-categories/${id}/restore`);
    return normalizeCategory(data.data);
  },

  async get(id: string): Promise<ServiceCategory> {
    const { data } = await api.get(`/service-categories/${id}`);
    return normalizeCategory(data.data);
  },

  async byType(type: ServiceType, tenantId?: string): Promise<ServiceCategory[]> {
    const { data } = await api.get(`/service-categories/by-type/${type}`, { params: { tenantId } });
    return (data.data ?? []).map(normalizeCategory);
  },

  // CAT-04 — o backend agora roda o MESMO motor da corrida real (PricingRule
  // → categoria → tarifa dinâmica → serviços). O retorno é o breakdown
  // completo (tarifaBase, acrescimoPercentual, taxasAdicionais, totalServicos,
  // total, breakdown.fonte).
  async simulate(id: string, km: number, minutos: number, serviceOptionIds?: string[]): Promise<CategoryFareSimulation> {
    const { data } = await api.get(`/service-categories/${id}/simulate`, {
      params: { km, minutos, serviceOptionIds: serviceOptionIds?.join(',') || undefined },
    });
    return data.data;
  },

  // Simula uma categoria ainda não salva (tela de criação / edição antes de salvar).
  async simulatePayload(payload: Partial<ServiceCategory>, km: number, minutos: number, serviceOptionIds?: string[]): Promise<CategoryFareSimulation> {
    const { data } = await api.post('/service-categories/simulate', { ...payload, km, minutos, serviceOptionIds });
    return data.data;
  },

  async create(payload: Partial<ServiceCategory>): Promise<ServiceCategory> {
    const { data } = await api.post('/service-categories', payload);
    return normalizeCategory(data.data);
  },

  async update(id: string, payload: Partial<ServiceCategory>): Promise<ServiceCategory> {
    const { data } = await api.patch(`/service-categories/${id}`, payload);
    return normalizeCategory(data.data);
  },

  async toggleActive(id: string): Promise<ServiceCategory> {
    const { data } = await api.patch(`/service-categories/${id}/toggle-active`);
    return normalizeCategory(data.data);
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/service-categories/${id}`);
  },
};
