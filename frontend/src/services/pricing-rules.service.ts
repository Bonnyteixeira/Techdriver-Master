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

export interface UpsertPricingRulePayload {
  baseFare: number;
  pricePerKm: number;
  pricePerMinute: number;
  minimumFare: number;
  active?: boolean;
}

export const pricingRulesService = {
  async findActive(tenantId: string): Promise<PricingRule | null> {
    const { data } = await api.get(`/pricing-rules/${tenantId}`);
    return data.data ?? null;
  },

  async upsert(tenantId: string, payload: UpsertPricingRulePayload): Promise<PricingRule> {
    const { data } = await api.post(`/pricing-rules/${tenantId}`, payload);
    return data.data;
  },

  async simulate(tenantId: string, km: number, minutos: number): Promise<number | null> {
    const { data } = await api.get(`/pricing-rules/${tenantId}/simulate`, { params: { km, minutos } });
    return data.data?.estimatedFare ?? null;
  },
};
