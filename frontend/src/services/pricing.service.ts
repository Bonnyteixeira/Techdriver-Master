import api from './api';

export interface PricingRule {
  id: string;
  tenantId: string;
  baseFare: number;
  pricePerKm: number;
  pricePerMinute: number;
  minimumFare: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PricingSimulation {
  fare: number;
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  minimumApplied: boolean;
}

export const pricingService = {
  async getActive(tenantId: string): Promise<PricingRule | null> {
    const { data } = await api.get(`/pricing-rules/${tenantId}`);
    return data.data ?? null;
  },

  async upsert(tenantId: string, payload: Partial<PricingRule>): Promise<PricingRule> {
    const { data } = await api.post(`/pricing-rules/${tenantId}`, payload);
    return data.data;
  },

  async simulate(tenantId: string, km: number, minutos: number): Promise<PricingSimulation> {
    const { data } = await api.get(`/pricing-rules/${tenantId}/simulate`, { params: { km, minutos } });
    return data.data;
  },
};
