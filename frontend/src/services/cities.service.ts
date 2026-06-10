import api from "./api";

export type CityStatus = "ATIVA" | "INATIVA" | "ENCERRADA";
export type CityType = "PROPRIA" | "FRANQUIA" | "WHITE_LABEL";

export interface City {
  id: string;
  name: string;
  state: string;
  country: string;
  cityType: CityType;
  status: CityStatus;
  tenantId: string;
  radiusKm: number;
  suspensionReason: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listarCidades(params?: {
  tenantId?: string;
  status?: CityStatus;
  cityType?: CityType;
}): Promise<City[]> {
  const { data } = await api.get("/cities", { params });
  return data.data as City[];
}

export async function buscarCidade(id: string): Promise<City> {
  const { data } = await api.get(`/cities/${id}`);
  return data.data as City;
}

export async function criarCidade(payload: Partial<City>): Promise<City> {
  const { data } = await api.post("/cities", payload);
  return data.data as City;
}

export async function atualizarCidade(id: string, payload: Partial<City>): Promise<City> {
  const { data } = await api.patch(`/cities/${id}`, payload);
  return data.data as City;
}

export interface CidadesStats {
  total: number;
  ativas: number;
  proprias: number;
  franquias: number;
  whiteLabels: number;
}

export async function estatisticasCidades(tenantId?: string): Promise<CidadesStats> {
  const { data } = await api.get("/cities/stats", { params: { tenantId } });
  return data.data as CidadesStats;
}
