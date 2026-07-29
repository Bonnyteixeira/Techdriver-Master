import api from './api';

export type BillingType = 'COMMISSION' | 'DAILY_FEE' | 'MONTHLY_SUBSCRIPTION' | 'HYBRID';

export interface BillingPlan {
  id: string;
  tenantId: string;
  name: string;
  billingType: BillingType;
  value: number;
  secondaryValue?: number | null;
  paymentConfig?: Record<string, unknown> | null;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type SubscriptionStatus = "ATIVO" | "INATIVO" | "EXPIRADO" | "CANCELADO" | "INADIMPLENTE";
export type SubscriptionPaymentMethod = "A_VISTA" | "DEBITO" | "CREDITO" | "PARCELADO";

export interface DriverSubscription {
  id: string;
  driverId: string;
  planId: string;
  startedAt: string;
  expiresAt: string | null;
  status: SubscriptionStatus;
  paymentMethod: SubscriptionPaymentMethod;
  installments: number;
}

export interface SubscriptionWithDetails extends DriverSubscription {
  motoristaNome: string;
  tenantId: string;
  planoNome: string;
  planoValor: number;
  billingType: BillingType;
}

export type DiariaStatus = "PAGA" | "PENDENTE" | "ATRASADA";

export interface DiariaPagamento {
  id: string;
  tenantId: string;
  driverId: string;
  motoristaNome: string;
  referenceDate: string;
  value: number;
  status: DiariaStatus;
  paidAt: string | null;
}

export interface DiariaStats {
  totalRecebido: number;
  totalPendenteValor: number;
  totalPendenteCount: number;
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

  async criarAssinatura(
    driverId: string,
    planId: string,
    expiresAt?: string,
    paymentMethod?: SubscriptionPaymentMethod,
    installments?: number,
  ): Promise<DriverSubscription> {
    const { data } = await api.post(`/billing-plans/subscriptions`, { driverId, planId, expiresAt, paymentMethod, installments });
    return data.data;
  },

  async assinaturasPorMotorista(driverId: string): Promise<DriverSubscription[]> {
    const { data } = await api.get(`/billing-plans/subscriptions/driver/${driverId}`);
    return data.data ?? [];
  },

  async listarAssinaturas(tenantId?: string): Promise<SubscriptionWithDetails[]> {
    const { data } = await api.get(`/billing-plans/subscriptions`, { params: { tenantId } });
    return data.data ?? [];
  },

  async renovarAssinatura(id: string, expiresAt?: string): Promise<DriverSubscription> {
    const { data } = await api.patch(`/billing-plans/subscriptions/${id}/renovar`, { expiresAt });
    return data.data;
  },

  async cancelarAssinatura(id: string): Promise<DriverSubscription> {
    const { data } = await api.patch(`/billing-plans/subscriptions/${id}/cancelar`);
    return data.data;
  },

  async listarDiarias(tenantId?: string, status?: DiariaStatus): Promise<DiariaPagamento[]> {
    const { data } = await api.get(`/billing-plans/diarias`, { params: { tenantId, status } });
    return data.data ?? [];
  },

  async diariaStats(tenantId?: string): Promise<DiariaStats> {
    const { data } = await api.get(`/billing-plans/diarias/stats`, { params: { tenantId } });
    return data.data;
  },

  async registrarDiaria(driverId: string, referenceDate?: string, value?: number): Promise<DiariaPagamento> {
    const { data } = await api.post(`/billing-plans/diarias`, { driverId, referenceDate, value });
    return data.data;
  },

  async pagarDiaria(id: string): Promise<DiariaPagamento> {
    const { data } = await api.patch(`/billing-plans/diarias/${id}/pagar`);
    return data.data;
  },
};
