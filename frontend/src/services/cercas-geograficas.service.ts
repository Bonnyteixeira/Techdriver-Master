// Serviço local (localStorage) para o módulo Cercas Geográficas.
// Não existe backend de geofencing no projeto ainda — segue o mesmo padrão
// mock-com-persistência já usado em outros módulos (ex.: rascunho do wizard
// de Franquias), mantendo tudo funcional e tenant-scoped no cliente.

export type TipoCobertura = "CIDADE_INTEIRA" | "PERSONALIZADA";
export type TipoDesenho = "POLIGONO" | "CIRCULO";
export type StatusCerca = "Ativa" | "Inativa";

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
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "techdriver-cercas-geograficas";

const DEFAULT_REGRAS: RegrasOperacionais = {
  permitirEmbarque: true,
  permitirDesembarque: true,
  permitirInicioCorrida: true,
  permitirFinalizacaoCorrida: true,
};

function seed(): CercaGeografica[] {
  const now = new Date().toISOString();
  return [
    {
      id: "cerca-001",
      tenantId: undefined,
      nome: "Centro Expandido",
      descricao: "Área central de maior movimentação da cidade.",
      status: "Ativa",
      cidadeId: "seed-catanduva",
      cidadeNome: "Catanduva/SP",
      tipoCobertura: "PERSONALIZADA",
      tipoDesenho: "POLIGONO",
      poligono: [
        { lat: -21.1381, lng: -48.9769 },
        { lat: -21.1329, lng: -48.9678 },
        { lat: -21.1417, lng: -48.9598 },
        { lat: -21.1468, lng: -48.9711 },
      ],
      circuloCentro: null,
      circuloRaioMetros: 0,
      centro: { lat: -21.1399, lng: -48.9689 },
      areaKm2: 3.8,
      categoriasTodas: true,
      categoriasIds: [],
      regras: DEFAULT_REGRAS,
      cor: "#0055FF",
      transparencia: 35,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cerca-002",
      tenantId: undefined,
      nome: "Aeroporto Estadual",
      descricao: "Área de embarque e desembarque no terminal aéreo.",
      status: "Ativa",
      cidadeId: "seed-catanduva",
      cidadeNome: "Catanduva/SP",
      tipoCobertura: "PERSONALIZADA",
      tipoDesenho: "CIRCULO",
      poligono: [],
      circuloCentro: { lat: -21.1147, lng: -48.9772 },
      circuloRaioMetros: 1200,
      centro: { lat: -21.1147, lng: -48.9772 },
      areaKm2: 4.5,
      categoriasTodas: false,
      categoriasIds: [],
      regras: { ...DEFAULT_REGRAS, permitirInicioCorrida: false },
      cor: "#F59E0B",
      transparencia: 35,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cerca-003",
      tenantId: undefined,
      nome: "Cidade Inteira — Araraquara",
      descricao: "Cobertura total do município para operação padrão.",
      status: "Ativa",
      cidadeId: "seed-araraquara",
      cidadeNome: "Araraquara/SP",
      tipoCobertura: "CIDADE_INTEIRA",
      tipoDesenho: "POLIGONO",
      poligono: [],
      circuloCentro: null,
      circuloRaioMetros: 0,
      centro: { lat: -21.7845, lng: -48.1756 },
      areaKm2: 817.7,
      categoriasTodas: true,
      categoriasIds: [],
      regras: DEFAULT_REGRAS,
      cor: "#00C896",
      transparencia: 30,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function readAll(): CercaGeografica[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const initial = seed();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(raw) as CercaGeografica[];
  } catch {
    return [];
  }
}

function writeAll(cercas: CercaGeografica[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cercas));
}

function genId(): string {
  return `cerca-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 120));

export const cercasGeograficasService = {
  async list(tenantId?: string): Promise<CercaGeografica[]> {
    await delay();
    const all = readAll();
    if (!tenantId) return all;
    return all.filter((c) => !c.tenantId || c.tenantId === tenantId);
  },

  async get(id: string): Promise<CercaGeografica | null> {
    await delay();
    return readAll().find((c) => c.id === id) ?? null;
  },

  async create(payload: Omit<CercaGeografica, "id" | "createdAt" | "updatedAt">): Promise<CercaGeografica> {
    await delay();
    const now = new Date().toISOString();
    const nova: CercaGeografica = { ...payload, id: genId(), createdAt: now, updatedAt: now };
    const all = readAll();
    all.unshift(nova);
    writeAll(all);
    return nova;
  },

  async update(id: string, payload: Partial<CercaGeografica>): Promise<CercaGeografica | null> {
    await delay();
    const all = readAll();
    const index = all.findIndex((c) => c.id === id);
    if (index === -1) return null;
    all[index] = { ...all[index], ...payload, id, updatedAt: new Date().toISOString() };
    writeAll(all);
    return all[index];
  },

  async duplicate(id: string): Promise<CercaGeografica | null> {
    await delay();
    const original = readAll().find((c) => c.id === id);
    if (!original) return null;
    const now = new Date().toISOString();
    const copia: CercaGeografica = { ...original, id: genId(), nome: `${original.nome} • Cópia`, status: "Inativa", createdAt: now, updatedAt: now };
    const all = readAll();
    all.unshift(copia);
    writeAll(all);
    return copia;
  },

  async toggleActive(id: string): Promise<CercaGeografica | null> {
    const cerca = await this.get(id);
    if (!cerca) return null;
    return this.update(id, { status: cerca.status === "Ativa" ? "Inativa" : "Ativa" });
  },

  async remove(id: string): Promise<void> {
    await delay();
    writeAll(readAll().filter((c) => c.id !== id));
  },
};
