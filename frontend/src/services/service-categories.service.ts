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
  active: boolean;
  createdAt: string;
  updatedAt: string;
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
  async list(tenantId?: string, activeOnly = false): Promise<ServiceCategory[]> {
    const { data } = await api.get('/service-categories', { params: { tenantId, activeOnly } });
    return (data.data ?? []).map(normalizeCategory);
  },

  async get(id: string): Promise<ServiceCategory> {
    const { data } = await api.get(`/service-categories/${id}`);
    return normalizeCategory(data.data);
  },

  async byType(type: ServiceType, tenantId?: string): Promise<ServiceCategory[]> {
    const { data } = await api.get(`/service-categories/by-type/${type}`, { params: { tenantId } });
    return (data.data ?? []).map(normalizeCategory);
  },

  async simulate(id: string, km: number, minutos: number) {
    const { data } = await api.get(`/service-categories/${id}/simulate`, { params: { km, minutos } });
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
