import api from "./api";
import type { AcessoAppCredenciais } from "./acesso-app.types";

export type PassageiroStatus = "ATIVO" | "INATIVO" | "BLOQUEADO" | "PENDENTE";

export interface Passageiro {
  id: string;
  tenantId: string;
  /** Conta de login do app vinculada (null = cadastro antigo do painel, sem acesso). */
  userId?: string | null;
  name: string;
  email: string;
  phone: string | null;
  cpf: string | null;
  birthDate?: string | null;
  profilePhotoUrl?: string | null;
  address?: string | null;
  addressNumber?: string | null;
  addressComplement?: string | null;
  neighborhood?: string | null;
  country?: string | null;
  city: string | null;
  state: string | null;
  zipCode?: string | null;
  referralCode?: string | null;
  referredBy?: string | null;
  status: PassageiroStatus;
  rating: number;
  totalRides: number;
  lastRideAt?: string | null;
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
  // GATE IA & INSIGHTS v2 — agregações reais em SQL (sem cap de linhas), ver
  // PassageirosService.getStats. Opcionais só porque outros consumidores mais
  // antigos de /passageiros/stats não os leem.
  novos?: number;
  recorrentes?: number;
  taxaRetencao?: number;
  concentracaoPorCidade?: { label: string; value: number }[];
}

function normalizePassageiro(raw: Passageiro): Passageiro {
  return {
    ...raw,
    rating: Number(raw.rating) || 0,
    totalRides: Number(raw.totalRides) || 0,
    balance: Number(raw.balance) || 0,
  };
}

export async function listarPassageiros(params?: {
  tenantId?: string;
  status?: PassageiroStatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Passageiro>> {
  const { data } = await api.get("/passageiros", { params });
  return { ...data, data: (data.data ?? []).map(normalizePassageiro) } as PaginatedResponse<Passageiro>;
}

export async function buscarPassageiro(id: string): Promise<Passageiro> {
  const { data } = await api.get(`/passageiros/${id}`);
  return normalizePassageiro(data.data as Passageiro);
}

export async function estatisticasPassageiros(tenantId?: string): Promise<PassageirosStats> {
  const { data } = await api.get("/passageiros/stats", { params: { tenantId } });
  return data.data as PassageirosStats;
}

// Cadastro manual já gera o login do app (senha temporária + troca obrigatória).
export async function criarPassageiro(payload: Partial<Passageiro> & { tenantId: string; name: string; email: string }): Promise<Passageiro & { acessoApp?: AcessoAppCredenciais }> {
  const { data } = await api.post("/passageiros", payload);
  return { ...normalizePassageiro(data.data as Passageiro), acessoApp: data.data?.acessoApp };
}

// Gera (ou redefine) o login do app — nova senha temporária, troca obrigatória no próximo acesso.
export async function gerarAcessoAppPassageiro(id: string): Promise<AcessoAppCredenciais> {
  const { data } = await api.post(`/passageiros/${id}/acesso-app`);
  return data.data as AcessoAppCredenciais;
}

export async function atualizarPassageiro(id: string, payload: Partial<Passageiro>): Promise<Passageiro> {
  const { data } = await api.patch(`/passageiros/${id}`, payload);
  return normalizePassageiro(data.data as Passageiro);
}

export async function bloquearPassageiro(id: string, reason: string): Promise<Passageiro> {
  const { data } = await api.patch(`/passageiros/${id}/block`, { reason });
  return normalizePassageiro(data.data as Passageiro);
}

export async function ativarPassageiro(id: string): Promise<Passageiro> {
  const { data } = await api.patch(`/passageiros/${id}/activate`);
  return normalizePassageiro(data.data as Passageiro);
}

export async function removerPassageiro(id: string): Promise<void> {
  await api.delete(`/passageiros/${id}`);
}
