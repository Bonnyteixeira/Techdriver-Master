import api from './api';

export interface FranchiseeStats {
  tenantId: string;
  tenantName: string;
  totalCorridas: number;
  faturamento: number;
  royalty: number;
  royaltyStatus: 'PENDENTE' | 'PAGO' | 'ATRASADO';
  motoristasAtivos: number;
  driversSatisfaction: number;
}

export interface FranchiseeRoyalty {
  id: string;
  tenantId: string;
  royaltyType: string;
  percentual?: number;
  fixedAmount?: number;
  minAmount?: number;
  active: boolean;
}

export async function getDashboardFranqueado(tenantId: string): Promise<FranchiseeStats> {
  const { data } = await api.get(`/franchisees/${tenantId}/dashboard`);
  return data.data;
}

export async function getRoyaltyConfig(tenantId: string): Promise<FranchiseeRoyalty> {
  const { data } = await api.get(`/franchisees/${tenantId}/royalty`);
  return data.data;
}

export async function listarCorridas(tenantId: string, page = 1, limit = 20, params?: Record<string, unknown>) {
  const { data } = await api.get(`/corridas`, { params: { tenantId, page, limit, ...params } });
  return data;
}

export async function listarMotoristasFranqueado(tenantId: string, page = 1, limit = 20) {
  const { data } = await api.get(`/motoristas`, { params: { tenantId, page, limit } });
  return data;
}

export async function getFinancialSummary(tenantId: string, month?: number, year?: number) {
  const { data } = await api.get(`/franchisees/${tenantId}/financial`, { params: { month, year } });
  return data.data;
}

export async function listarRoyalties(tenantId: string) {
  const { data } = await api.get(`/franchisees/${tenantId}/royalties`);
  return data;
}
