import api from "./api";

export type MotoristaStatus =
  | "PENDENTE"
  | "EM_ANALISE"
  | "ATIVO"
  | "SUSPENSO"
  | "BLOQUEADO"
  | "INATIVO";

export type CnhCategoria = "A" | "B" | "AB" | "C" | "D" | "E";

export interface Motorista {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone?: string | null;
  cpf: string;
  birthDate?: string | null;
  cnhNumber?: string | null;
  cnhCategory?: CnhCategoria | null;
  cnhExpiry?: string | null;
  status: MotoristaStatus;
  profilePhotoUrl?: string | null;
  cnhFrontUrl?: string | null;
  cnhBackUrl?: string | null;
  addressProofUrl?: string | null;
  rating: number;
  totalRides: number;
  balance: number;
  pixKey?: string | null;
  pixKeyType?: string | null;
  suspensionReason?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  // Não persistido de forma confiável no backend atual (o endpoint existe,
  // mas a entidade não tem essa coluna) — tratado como overlay local no módulo.
  onlineStatus?: "ONLINE" | "OFFLINE" | "BUSY";
  enabledCategories?: Record<string, boolean> | null;
  lastRideAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface MotoristasStats {
  total: number;
  ativos: number;
  pendentes: number;
  suspensos: number;
}

function normalizeMotorista(raw: Motorista): Motorista {
  return {
    ...raw,
    rating: Number(raw.rating) || 0,
    totalRides: Number(raw.totalRides) || 0,
    balance: Number(raw.balance) || 0,
  };
}

export async function listarMotoristas(params?: {
  tenantId?: string;
  status?: MotoristaStatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Motorista>> {
  const { data } = await api.get("/motoristas", { params });
  return { ...data, data: (data.data ?? []).map(normalizeMotorista) } as PaginatedResponse<Motorista>;
}

export async function buscarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.get(`/motoristas/${id}`);
  return normalizeMotorista(data.data as Motorista);
}

export async function estatisticasMotoristas(tenantId?: string): Promise<MotoristasStats> {
  const { data } = await api.get("/motoristas/stats", { params: { tenantId } });
  return data.data as MotoristasStats;
}

export async function criarMotorista(payload: Partial<Motorista> & { tenantId: string; name: string; email: string; cpf: string }): Promise<Motorista> {
  const { data } = await api.post("/motoristas", payload);
  return normalizeMotorista(data.data as Motorista);
}

export async function atualizarMotorista(id: string, payload: Partial<Motorista>): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}`, payload);
  return normalizeMotorista(data.data as Motorista);
}

export async function aprovarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/approve`);
  return normalizeMotorista(data.data as Motorista);
}

export async function ativarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/activate`);
  return normalizeMotorista(data.data as Motorista);
}

export async function suspenderMotorista(id: string, reason: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/suspend`, { reason });
  return normalizeMotorista(data.data as Motorista);
}

export async function bloquearMotorista(id: string, reason: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/block`, { reason });
  return normalizeMotorista(data.data as Motorista);
}

export async function removerMotorista(id: string): Promise<void> {
  await api.delete(`/motoristas/${id}`);
}
