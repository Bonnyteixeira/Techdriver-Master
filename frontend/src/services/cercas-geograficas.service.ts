// Módulo Cercas Geográficas — geofencing real (backend/src/geofences). tenantId
// ausente = cerca de rede (criada pela Matriz, visível para todas as franquias);
// presente = cerca própria da franquia. cidadeNome vem resolvido pelo backend
// (lookup contra CitiesService), não precisa ser buscado/montado aqui.
import api from "./api";

export type TipoCobertura = "CIDADE_INTEIRA" | "PERSONALIZADA";
export type TipoDesenho = "POLIGONO" | "CIRCULO";
export type StatusCerca = "Ativa" | "Inativa";

// Usados só pelas abas "Zonas Urbanas"/"Áreas Operacionais" da Central de
// Inteligência Urbana — mesma tabela/entidade das cercas de despacho
// tradicionais (categoriaUrbana ausente/null), ver ROADMAP.md.
export type CategoriaUrbana = "ZONA_URBANA" | "AREA_OPERACIONAL";
export type TipoAreaOperacional = "PREMIUM" | "RESTRITA" | "EMBARQUE" | "ALTA_DEMANDA" | "CORPORATIVA";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RegrasOperacionais {
  permitirEmbarque: boolean;
  permitirDesembarque: boolean;
  permitirInicioCorrida: boolean;
  permitirFinalizacaoCorrida: boolean;
}

export interface CercaGeografica {
  id: string;
  tenantId?: string;
  nome: string;
  descricao: string;
  status: StatusCerca;
  cidadeId: string;
  cidadeNome: string;
  tipoCobertura: TipoCobertura;
  tipoDesenho: TipoDesenho;
  poligono: LatLng[];
  circuloCentro: LatLng | null;
  circuloRaioMetros: number;
  centro: LatLng;
  areaKm2: number;
  categoriasTodas: boolean;
  categoriasIds: string[];
  regras: RegrasOperacionais;
  cor: string;
  transparencia: number;
  categoriaUrbana?: CategoriaUrbana | null;
  tipoAreaOperacional?: TipoAreaOperacional | null;
  multiplicadorTarifa?: number | null;
  prioridadeDistribuicao?: number | null;
  createdAt: string;
  updatedAt: string;
}

// O driver do Postgres devolve DECIMAL como string em qualquer linha vinda de um
// SELECT real (o backend já normaliza com Number() antes de responder, mas
// normaliza de novo aqui por segurança — mesmo padrão de seguranca-risco-mock.service.ts).
function normalizar(raw: any): CercaGeografica {
  return {
    ...raw,
    tenantId: raw.tenantId ?? undefined,
    circuloRaioMetros: Number(raw.circuloRaioMetros ?? 0),
    areaKm2: Number(raw.areaKm2 ?? 0),
    multiplicadorTarifa: raw.multiplicadorTarifa != null ? Number(raw.multiplicadorTarifa) : null,
  };
}

export const cercasGeograficasService = {
  async list(tenantId?: string, categoriaUrbana?: CategoriaUrbana): Promise<CercaGeografica[]> {
    const params: Record<string, string> = {};
    if (tenantId) params.tenantId = tenantId;
    if (categoriaUrbana) params.categoriaUrbana = categoriaUrbana;
    const { data } = await api.get("/geofences", Object.keys(params).length ? { params } : undefined);
    return (data.data as any[]).map(normalizar);
  },

  async get(id: string): Promise<CercaGeografica | null> {
    try {
      const { data } = await api.get(`/geofences/${id}`);
      return normalizar(data.data);
    } catch {
      return null;
    }
  },

  async create(payload: Omit<CercaGeografica, "id" | "createdAt" | "updatedAt" | "cidadeNome">): Promise<CercaGeografica> {
    const { data } = await api.post("/geofences", payload);
    return normalizar(data.data);
  },

  async update(id: string, payload: Partial<Omit<CercaGeografica, "cidadeNome">>): Promise<CercaGeografica | null> {
    try {
      const { data } = await api.patch(`/geofences/${id}`, payload);
      return normalizar(data.data);
    } catch {
      return null;
    }
  },

  async duplicate(id: string): Promise<CercaGeografica | null> {
    try {
      const { data } = await api.post(`/geofences/${id}/duplicate`);
      return normalizar(data.data);
    } catch {
      return null;
    }
  },

  async toggleActive(id: string): Promise<CercaGeografica | null> {
    try {
      const { data } = await api.patch(`/geofences/${id}/toggle-active`);
      return normalizar(data.data);
    } catch {
      return null;
    }
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/geofences/${id}`);
  },
};
