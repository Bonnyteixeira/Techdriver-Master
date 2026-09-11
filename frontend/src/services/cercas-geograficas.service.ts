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

// Amostra usada APENAS em desenvolvimento (`npm run dev`) quando o backend ainda
// não tem cercas cadastradas — permite visualizar o Dashboard/Listagem do módulo
// (cards, mapa, lista) sem depender de seed. Nunca entra em build de produção
// (`import.meta.env.DEV` é `false` lá) e só preenche quando a resposta vem vazia.
function quadrado(centro: LatLng, d: number): LatLng[] {
  return [
    { lat: centro.lat + d, lng: centro.lng - d },
    { lat: centro.lat + d, lng: centro.lng + d },
    { lat: centro.lat - d, lng: centro.lng + d },
    { lat: centro.lat - d, lng: centro.lng - d },
  ];
}
const REGRAS_PADRAO: RegrasOperacionais = {
  permitirEmbarque: true, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true,
};
const CATANDUVA: LatLng = { lat: -21.1381, lng: -48.9739 };
const RIO_PRETO: LatLng = { lat: -20.8113, lng: -49.3758 };
const ARARAQUARA: LatLng = { lat: -21.7845, lng: -48.1756 };

function amostraCerca(over: Partial<CercaGeografica>): CercaGeografica {
  const base: CercaGeografica = {
    id: "", tenantId: undefined, nome: "", descricao: "", status: "Ativa",
    cidadeId: "dev", cidadeNome: "", tipoCobertura: "PERSONALIZADA", tipoDesenho: "POLIGONO",
    poligono: [], circuloCentro: null, circuloRaioMetros: 0, centro: CATANDUVA, areaKm2: 0,
    categoriasTodas: true, categoriasIds: [], regras: REGRAS_PADRAO, cor: "#0055FF", transparencia: 35,
    categoriaUrbana: null, tipoAreaOperacional: null, multiplicadorTarifa: null, prioridadeDistribuicao: null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  return { ...base, ...over };
}

const CERCAS_AMOSTRA_DEV: CercaGeografica[] = [
  amostraCerca({ id: "dev-1", nome: "Centro Expandido", descricao: "Área central de maior movimentação.", cidadeNome: "Catanduva/SP", tipoDesenho: "POLIGONO", poligono: quadrado(CATANDUVA, 0.018), centro: CATANDUVA, areaKm2: 14.2, cor: "#0055FF", createdAt: "2026-09-12T10:00:00Z" }),
  amostraCerca({ id: "dev-2", nome: "Zona Sul", cidadeNome: "São José do Rio Preto/SP", tipoDesenho: "CIRCULO", circuloCentro: { lat: RIO_PRETO.lat - 0.03, lng: RIO_PRETO.lng }, circuloRaioMetros: 2600, centro: { lat: RIO_PRETO.lat - 0.03, lng: RIO_PRETO.lng }, areaKm2: 21.2, cor: "#00C896", createdAt: "2026-09-10T09:00:00Z" }),
  amostraCerca({ id: "dev-3", nome: "Distrito Industrial", status: "Inativa", cidadeNome: "Araraquara/SP", tipoCobertura: "CIDADE_INTEIRA", centro: ARARAQUARA, cor: "#F59E0B", createdAt: "2026-09-08T14:00:00Z" }),
  amostraCerca({ id: "dev-4", nome: "Orla / Beira-Rio", cidadeNome: "Catanduva/SP", tipoDesenho: "POLIGONO", poligono: quadrado({ lat: CATANDUVA.lat + 0.03, lng: CATANDUVA.lng + 0.02 }, 0.012), centro: { lat: CATANDUVA.lat + 0.03, lng: CATANDUVA.lng + 0.02 }, areaKm2: 6.4, cor: "#A855F7", createdAt: "2026-09-05T11:00:00Z" }),
  amostraCerca({ id: "dev-5", nome: "Aeroporto", cidadeNome: "São José do Rio Preto/SP", tipoDesenho: "CIRCULO", circuloCentro: { lat: RIO_PRETO.lat + 0.04, lng: RIO_PRETO.lng - 0.02 }, circuloRaioMetros: 1800, centro: { lat: RIO_PRETO.lat + 0.04, lng: RIO_PRETO.lng - 0.02 }, areaKm2: 10.2, cor: "#EC4899", createdAt: "2026-09-02T08:00:00Z" }),
];

export const cercasGeograficasService = {
  async list(tenantId?: string, categoriaUrbana?: CategoriaUrbana): Promise<CercaGeografica[]> {
    const params: Record<string, string> = {};
    if (tenantId) params.tenantId = tenantId;
    if (categoriaUrbana) params.categoriaUrbana = categoriaUrbana;
    const { data } = await api.get("/geofences", Object.keys(params).length ? { params } : undefined);
    const lista = (data.data as any[]).map(normalizar);
    if (import.meta.env.DEV && lista.length === 0 && !categoriaUrbana) {
      // eslint-disable-next-line no-console
      console.info("[cercas-geograficas] Sem cercas reais — exibindo amostra de desenvolvimento.");
      return CERCAS_AMOSTRA_DEV;
    }
    return lista;
  },

  async get(id: string): Promise<CercaGeografica | null> {
    if (import.meta.env.DEV && id.startsWith("dev-")) {
      return CERCAS_AMOSTRA_DEV.find((c) => c.id === id) ?? null;
    }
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
