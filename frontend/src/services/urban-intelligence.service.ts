// Central de Inteligência Urbana — backend/src/urban-intelligence. Compõe
// dados de vários módulos já reais (Geofences/Corridas-Heatmap/AI-Insights) e
// expõe os 3 conceitos genuinamente novos do módulo: Pontos Estratégicos,
// Eventos Urbanos e Rotas Críticas (insumo da aba Mobilidade e Trânsito).
import api from "./api";
import type { AiInsights } from "./ai.service";

export interface InsightsUrbanos extends AiInsights {
  urbano: {
    eventosAtivos: number;
    areasOperacionaisAtivas: number;
    correlacoes: string[];
  };
}

export type StrategicPointTipo = "HOSPITAL" | "AEROPORTO" | "RODOVIARIA" | "UNIVERSIDADE" | "SHOPPING" | "ESTADIO" | "PARQUE" | "PONTO_TURISTICO";
export type UrbanEventTipo = "SHOW" | "FEIRA" | "CONGRESSO" | "EXPOSICAO" | "ESPORTIVO" | "FESTA_REGIONAL";
export type UrbanEventImpacto = "BAIXO" | "MEDIO" | "ALTO" | "MUITO_ALTO";
export type UrbanEventStatus = "PLANEJADO" | "EM_ANDAMENTO" | "ENCERRADO" | "CANCELADO";
export type NivelCongestionamento = "LEVE" | "MODERADO" | "INTENSO";

export interface StrategicPoint {
  id: string;
  tenantId: string | null;
  cidadeId: string;
  cidadeNome: string;
  nome: string;
  tipo: StrategicPointTipo;
  lat: number;
  lng: number;
  endereco: string | null;
  descricao: string | null;
  ativo: boolean;
}

export interface UrbanEvent {
  id: string;
  tenantId: string | null;
  cidadeId: string;
  cidadeNome: string;
  nome: string;
  tipo: UrbanEventTipo;
  dataInicio: string;
  dataFim: string;
  lat: number | null;
  lng: number | null;
  raioImpactoMetros: number;
  impactoEsperado: UrbanEventImpacto;
  status: UrbanEventStatus;
  local: string | null;
  descricao: string | null;
}

export interface CriticalRoute {
  id: string;
  tenantId: string | null;
  cidadeId: string;
  nome: string;
  origemEndereco: string;
  origemLat: number;
  origemLng: number;
  destinoEndereco: string;
  destinoLat: number;
  destinoLng: number;
  ativa: boolean;
}

export interface MobilidadeAvaliacao {
  id: string;
  nome: string;
  origemEndereco: string;
  destinoEndereco: string;
  distanciaKm: number;
  duracaoNormalMinutos: number;
  duracaoComTransitoMinutos: number;
  nivelCongestionamento: NivelCongestionamento;
}

export interface WeatherData {
  temperaturaC: number;
  condicao: string;
  descricao: string;
  icone: string;
  ventoKmh: number;
  umidade: number;
  chuvaProvavel: boolean;
  atualizadoEm: string;
}

export interface DashboardUrbano {
  fluxoAtual: { corridasEmAndamento: number; diaMaisMovimentado: string | null };
  areasMovimentadas: any[];
  eventosAtivos: number;
  zonasCadastradas: number;
  areasOperacionaisCadastradas: number;
  pontosEstrategicos: number;
  demanda: { totalCorridas: number; taxaCancelamento: number };
  corridasAmostraHeatmap: number;
  climaOperacional: WeatherData | null;
  generatedAt: string;
}

function normalizarPoint(raw: any): StrategicPoint {
  return { ...raw, lat: Number(raw.lat), lng: Number(raw.lng) };
}

function normalizarEvent(raw: any): UrbanEvent {
  return { ...raw, lat: raw.lat != null ? Number(raw.lat) : null, lng: raw.lng != null ? Number(raw.lng) : null };
}

function normalizarRoute(raw: any): CriticalRoute {
  return {
    ...raw,
    origemLat: Number(raw.origemLat), origemLng: Number(raw.origemLng),
    destinoLat: Number(raw.destinoLat), destinoLng: Number(raw.destinoLng),
  };
}

export const urbanIntelligenceService = {
  async getDashboard(tenantId?: string): Promise<DashboardUrbano> {
    const { data } = await api.get("/urban-intelligence/dashboard", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },

  async getWeather(cidadeId: string): Promise<WeatherData | null> {
    const { data } = await api.get("/urban-intelligence/weather", { params: { cidadeId } });
    return data.data;
  },

  async getMobilidade(cidadeId: string, tenantId?: string): Promise<MobilidadeAvaliacao[]> {
    const params: Record<string, string> = { cidadeId };
    if (tenantId) params.tenantId = tenantId;
    const { data } = await api.get("/urban-intelligence/mobilidade", { params });
    return data.data;
  },

  async getInsights(tenantId?: string): Promise<InsightsUrbanos> {
    const { data } = await api.get("/urban-intelligence/insights", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },

  // Pontos Estratégicos
  async listStrategicPoints(tenantId?: string): Promise<StrategicPoint[]> {
    const { data } = await api.get("/urban-intelligence/strategic-points", tenantId ? { params: { tenantId } } : undefined);
    return (data.data as any[]).map(normalizarPoint);
  },
  async createStrategicPoint(payload: Omit<StrategicPoint, "id" | "tenantId" | "cidadeNome">): Promise<StrategicPoint> {
    const { data } = await api.post("/urban-intelligence/strategic-points", payload);
    return normalizarPoint(data.data);
  },
  async updateStrategicPoint(id: string, payload: Partial<Omit<StrategicPoint, "id" | "tenantId" | "cidadeNome">>): Promise<StrategicPoint> {
    const { data } = await api.patch(`/urban-intelligence/strategic-points/${id}`, payload);
    return normalizarPoint(data.data);
  },
  async removeStrategicPoint(id: string): Promise<void> {
    await api.delete(`/urban-intelligence/strategic-points/${id}`);
  },

  // Eventos Urbanos
  async listUrbanEvents(tenantId?: string, ativo?: boolean): Promise<UrbanEvent[]> {
    const params: Record<string, string> = {};
    if (tenantId) params.tenantId = tenantId;
    if (ativo) params.ativo = "true";
    const { data } = await api.get("/urban-intelligence/urban-events", Object.keys(params).length ? { params } : undefined);
    return (data.data as any[]).map(normalizarEvent);
  },
  async createUrbanEvent(payload: Omit<UrbanEvent, "id" | "tenantId" | "cidadeNome">): Promise<UrbanEvent> {
    const { data } = await api.post("/urban-intelligence/urban-events", payload);
    return normalizarEvent(data.data);
  },
  async updateUrbanEvent(id: string, payload: Partial<Omit<UrbanEvent, "id" | "tenantId" | "cidadeNome">>): Promise<UrbanEvent> {
    const { data } = await api.patch(`/urban-intelligence/urban-events/${id}`, payload);
    return normalizarEvent(data.data);
  },
  async removeUrbanEvent(id: string): Promise<void> {
    await api.delete(`/urban-intelligence/urban-events/${id}`);
  },

  // Rotas Críticas (Mobilidade e Trânsito)
  async listCriticalRoutes(cidadeId?: string, tenantId?: string): Promise<CriticalRoute[]> {
    const params: Record<string, string> = {};
    if (cidadeId) params.cidadeId = cidadeId;
    if (tenantId) params.tenantId = tenantId;
    const { data } = await api.get("/urban-intelligence/critical-routes", Object.keys(params).length ? { params } : undefined);
    return (data.data as any[]).map(normalizarRoute);
  },
  async createCriticalRoute(payload: Omit<CriticalRoute, "id" | "tenantId">): Promise<CriticalRoute> {
    const { data } = await api.post("/urban-intelligence/critical-routes", payload);
    return normalizarRoute(data.data);
  },
  async updateCriticalRoute(id: string, payload: Partial<Omit<CriticalRoute, "id" | "tenantId">>): Promise<CriticalRoute> {
    const { data } = await api.patch(`/urban-intelligence/critical-routes/${id}`, payload);
    return normalizarRoute(data.data);
  },
  async removeCriticalRoute(id: string): Promise<void> {
    await api.delete(`/urban-intelligence/critical-routes/${id}`);
  },
};
