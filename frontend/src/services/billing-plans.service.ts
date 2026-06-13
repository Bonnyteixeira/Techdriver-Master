import api from './api';

export type BillingType = 'COMMISSION' | 'DAILY_FEE' | 'MONTHLY_SUBSCRIPTION' | 'HYBRID';

export interface BillingPlan {
  id: string;
  tenantId: string;
  name: string;
  billingType: BillingType;
  value: number;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface DriverSubscription {
  id: string;
  driverId: string;
  planId: string;
  plan?: BillingPlan;
  expiresAt?: string;
  createdAt: string;
}

export const billingPlansService = {
  async listAll(tenantId: string): Promise<BillingPlan[]> {
    const { data } = await api.get(`/billing-plans/tenant/${tenantId}`);
    return data.data ?? [];
  },

  async getActive(tenantId: string): Promise<BillingPlan | null> {
    const { data } = await api.get(`/billing-plans/tenant/${tenantId}/active`);
    return data.data ?? null;
  },

  async create(tenantId: string, payload: Partial<BillingPlan>): Promise<BillingPlan> {
    const { data } = await api.post(`/billing-plans/tenant/${tenantId}`, payload);
    return data.data;
  },

  async activate(planId: string): Promise<BillingPlan> {
    const { data } = await api.patch(`/billing-plans/${planId}/activate`);
    return data.data;
  },

  async simulate(tenantId: string, rideValue: number, driverId?: string) {
    const { data } = await api.post(`/billing-plans/tenant/${tenantId}/simulate`, { rideValue, driverId });
    return data.data;
  },
};
