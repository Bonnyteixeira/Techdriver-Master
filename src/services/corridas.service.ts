import api from "./api";

export type CorridaStatus =
  | "SOLICITADA"
  | "ACEITA"
  | "EM_ANDAMENTO"
  | "CONCLUIDA"
  | "CANCELADA"
  | "NAO_ENCONTRADO";

export interface Corrida {
  id: string;
  tenantId: string;
  passageiroId: string;
  motoristaId: string | null;
  origem: string;
  destino: string;
  distancia: number;
  status: CorridaStatus;
  valor: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export async function listarCorridas(params?: {
  tenantId?: string;
  status?: CorridaStatus;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Corrida>> {
  const { data } = await api.get("/corridas", { params });
  return data as PaginatedResponse<Corrida>;
}

export async function buscarCorrida(id: string): Promise<Corrida> {
  const { data } = await api.get(`/corridas/${id}`);
  return data.data as Corrida;
}

export interface CorridasStats {
  total: number;
  emAndamento: number;
  finalizadas: number;
  canceladas: number;
  receitaTotal: number;
}

export async function estatisticasCorridas(tenantId?: string): Promise<CorridasStats> {
  const { data } = await api.get("/corridas/stats", { params: { tenantId } });
  return data.data as CorridasStats;
}

export async function cancelarCorrida(id: string, motivo: string): Promise<Corrida> {
  const { data } = await api.patch(`/corridas/${id}/cancel`, { motivo });
  return data.data as Corrida;
}
