import api from './api';

export type ServiceType = 'PASSENGER' | 'MOTOTAXI' | 'DELIVERY' | 'CORPORATE' | 'SCHEDULED';

export interface ServiceCategory {
  id: string;
  tenantId?: string;
  name: string;
  description?: string;
  serviceType: ServiceType;
  baseFare: number;
  pricePerKm: number;
  pricePerMinute: number;
  minimumFare: number;
  iconUrl?: string;
  active: boolean;
  allowsScheduling: boolean;
  maxWeightKg?: number;
  createdAt: string;
  updatedAt: string;
}

export const serviceCategoriesService = {
  async list(tenantId?: string, activeOnly = false): Promise<ServiceCategory[]> {
    const { data } = await api.get('/service-categories', { params: { tenantId, activeOnly } });
    return data.data ?? [];
  },

  async get(id: string): Promise<ServiceCategory> {
    const { data } = await api.get(`/service-categories/${id}`);
    return data.data;
  },

  async byType(type: ServiceType, tenantId?: string): Promise<ServiceCategory[]> {
    const { data } = await api.get(`/service-categories/by-type/${type}`, { params: { tenantId } });
    return data.data ?? [];
  },

  async simulate(id: string, km: number, minutos: number) {
    const { data } = await api.get(`/service-categories/${id}/simulate`, { params: { km, minutos } });
    return data.data;
  },

  async create(payload: Partial<ServiceCategory>): Promise<ServiceCategory> {
    const { data } = await api.post('/service-categories', payload);
    return data.data;
  },

  async update(id: string, payload: Partial<ServiceCategory>): Promise<ServiceCategory> {
    const { data } = await api.patch(`/service-categories/${id}`, payload);
    return data.data;
  },

  async toggleActive(id: string): Promise<ServiceCategory> {
    const { data } = await api.patch(`/service-categories/${id}/toggle-active`);
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/service-categories/${id}`);
  },
};
