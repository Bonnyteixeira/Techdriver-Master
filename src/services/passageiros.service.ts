import api from "./api";

export type PassageiroStatus = "ATIVO" | "INATIVO" | "BLOQUEADO" | "PENDENTE";

export interface Passageiro {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string | null;
  cpf: string | null;
  city: string | null;
  state: string | null;
  status: PassageiroStatus;
  rating: number;
  totalRides: number;
  balance: number;
  blockReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface PassageirosStats {
  total: number;
  ativos: number;
  inativos: number;
  bloqueados: number;
}

export async function listarPassageiros(params?: {
  tenantId?: string;
  status?: PassageiroStatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Passageiro>> {
  const { data } = await api.get("/passageiros", { params });
  return data as PaginatedResponse<Passageiro>;
}

export async function buscarPassageiro(id: string): Promise<Passageiro> {
  const { data } = await api.get(`/passageiros/${id}`);
  return data.data as Passageiro;
}

export async function estatisticasPassageiros(tenantId?: string): Promise<PassageirosStats> {
  const { data } = await api.get("/passageiros/stats", { params: { tenantId } });
  return data.data as PassageirosStats;
}

export async function bloquearPassageiro(id: string, reason: string): Promise<Passageiro> {
  const { data } = await api.patch(`/passageiros/${id}/block`, { reason });
  return data.data as Passageiro;
}

export async function ativarPassageiro(id: string): Promise<Passageiro> {
  const { data } = await api.patch(`/passageiros/${id}/activate`);
  return data.data as Passageiro;
}
