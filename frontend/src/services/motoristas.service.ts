import api from "./api";

export type MotoristaSatus =
  | "ATIVO"
  | "PENDENTE"
  | "EM_ANALISE"
  | "SUSPENSO"
  | "BLOQUEADO"
  | "REJEITADO";

export interface Motorista {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  cnh: string;
  cidade: string;
  estado: string;
  avaliacao: number;
  totalCorridas: number;
  status: MotoristaSatus;
  onlineStatus: "ONLINE" | "OFFLINE" | "BUSY";
  tenantId: string;
  createdAt: string;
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

export async function listarMotoristas(params?: {
  tenantId?: string;
  status?: MotoristaSatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Motorista>> {
  const { data } = await api.get("/motoristas", { params });
  return data as PaginatedResponse<Motorista>;
}

export async function buscarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.get(`/motoristas/${id}`);
  return data.data as Motorista;
}

export async function estatisticasMotoristas(tenantId?: string): Promise<MotoristasStats> {
  const { data } = await api.get("/motoristas/stats", { params: { tenantId } });
  return data.data as MotoristasStats;
}

export async function aprovarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/approve`);
  return data.data as Motorista;
}

export async function ativarMotorista(id: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/activate`);
  return data.data as Motorista;
}

export async function suspenderMotorista(id: string, reason: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/suspend`, { reason });
  return data.data as Motorista;
}

export async function bloquearMotorista(id: string, reason: string): Promise<Motorista> {
  const { data } = await api.patch(`/motoristas/${id}/block`, { reason });
  return data.data as Motorista;
}
