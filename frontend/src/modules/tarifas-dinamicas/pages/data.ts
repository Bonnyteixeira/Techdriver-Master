// Regras de tarifa dinâmica — real (backend/src/dynamic-fares). Não é o
// mesmo conceito de pricing.service.ts/PricingRule (essa é UMA fórmula base
// por tenant; aqui são VÁRIAS regras nomeadas de acréscimo % por dia da
// semana + janela de horário, com aplicação a categorias específicas).
import api from "../../../services/api";

export type DiaSemana =
  | 'Segunda-feira'
  | 'Terça-feira'
  | 'Quarta-feira'
  | 'Quinta-feira'
  | 'Sexta-feira'
  | 'Sábado'
  | 'Domingo';

export const DIAS_SEMANA: DiaSemana[] = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];

// Achado 6 — tipo de acréscimo da faixa.
export type TipoAcrescimo = 'PERCENTUAL' | 'FIXO' | 'MISTO';

export interface FaixaHoraria {
  id: string;
  horaInicio: string;
  horaFim: string;
  percentual: number;
  tipo?: TipoAcrescimo;
  valorFixo?: number;
}

export type TipoAplicacao = 'Todas' | 'Especificas';
// Achado 7 — escopo geográfico da regra.
export type GeoEscopo = 'QUALQUER' | 'ORIGEM' | 'DESTINO' | 'ORIGEM_OU_DESTINO';
// Achado 5 — modo de combinação de regras do tenant.
export type ModoCombinacao = 'SOMA' | 'PRIORIDADE';

export interface RegraTarifaDinamica {
  id: string;
  nome: string;
  descricao: string;
  status: 'Ativo' | 'Inativo';
  dias: DiaSemana[];
  horarios: FaixaHoraria[];
  aplicacao: TipoAplicacao;
  categoriasIds: string[];
  prioridade: number;
  geofenceIds: string[];
  geoEscopo: GeoEscopo;
  // F2-12 — null = não depende de demanda.
  demandaMinima: number | null;
  createdAt: string;
  updatedAt: string;
}

function ruleFromApi(row: any): RegraTarifaDinamica {
  return {
    id: row.id,
    nome: row.nome,
    descricao: row.descricao ?? "",
    status: row.status === "ATIVO" ? "Ativo" : "Inativo",
    dias: row.dias ?? [],
    horarios: (row.horarios ?? []).map((h: any) => ({
      ...h, tipo: (h.tipo as TipoAcrescimo) ?? 'PERCENTUAL', valorFixo: Number(h.valorFixo ?? 0),
    })),
    aplicacao: row.aplicacao === "ESPECIFICAS" ? "Especificas" : "Todas",
    categoriasIds: row.categoriasIds ?? [],
    prioridade: Number(row.prioridade ?? 0),
    geofenceIds: row.geofenceIds ?? [],
    geoEscopo: (row.geoEscopo as GeoEscopo) ?? 'QUALQUER',
    demandaMinima: row.demandaMinima != null ? Number(row.demandaMinima) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function ruleToApi(rule: Omit<RegraTarifaDinamica, 'id' | 'createdAt' | 'updatedAt'>): Record<string, unknown> {
  return {
    nome: rule.nome,
    descricao: rule.descricao,
    status: rule.status === "Ativo" ? "ATIVO" : "INATIVO",
    dias: rule.dias,
    horarios: rule.horarios.map((h) => ({
      id: h.id, horaInicio: h.horaInicio, horaFim: h.horaFim,
      percentual: Number(h.percentual) || 0,
      tipo: h.tipo ?? 'PERCENTUAL', valorFixo: Number(h.valorFixo ?? 0),
    })),
    aplicacao: rule.aplicacao === "Especificas" ? "ESPECIFICAS" : "TODAS",
    categoriasIds: rule.categoriasIds,
    prioridade: Number(rule.prioridade ?? 0),
    geofenceIds: rule.geofenceIds ?? [],
    geoEscopo: rule.geoEscopo ?? 'QUALQUER',
    demandaMinima: rule.demandaMinima ?? null,
  };
}

export const dynamicFareConfigStore = {
  async get(tenantId?: string): Promise<ModoCombinacao> {
    const { data } = await api.get("/dynamic-fares/config", { params: { tenantId } });
    return (data.data?.modoCombinacao as ModoCombinacao) ?? 'SOMA';
  },
  async set(modo: ModoCombinacao, tenantId?: string): Promise<void> {
    await api.patch("/dynamic-fares/config", { modoCombinacao: modo }, { params: { tenantId } });
  },
};

export const tarifasDinamicasStore = {
  async list(tenantId?: string): Promise<RegraTarifaDinamica[]> {
    const { data } = await api.get("/dynamic-fares", { params: { tenantId } });
    return (data.data ?? []).map(ruleFromApi);
  },

  async get(id: string): Promise<RegraTarifaDinamica | undefined> {
    try {
      const { data } = await api.get(`/dynamic-fares/${id}`);
      return ruleFromApi(data.data);
    } catch {
      return undefined;
    }
  },

  async create(rule: Omit<RegraTarifaDinamica, 'id' | 'createdAt' | 'updatedAt'>, tenantId?: string): Promise<RegraTarifaDinamica> {
    // Papel de franquia: o backend trava no tenant do JWT — o param é opcional e
    // só serve para a Matriz escolher a operação alvo.
    const { data } = await api.post('/dynamic-fares', ruleToApi(rule), tenantId ? { params: { tenantId } } : undefined);
    return ruleFromApi(data.data);
  },

  async update(id: string, patch: Omit<RegraTarifaDinamica, 'id' | 'createdAt' | 'updatedAt'>): Promise<RegraTarifaDinamica | undefined> {
    const { data } = await api.patch(`/dynamic-fares/${id}`, ruleToApi(patch));
    return ruleFromApi(data.data);
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/dynamic-fares/${id}`);
  },

  async toggleActive(id: string): Promise<RegraTarifaDinamica | undefined> {
    const { data } = await api.patch(`/dynamic-fares/${id}/toggle-active`);
    return ruleFromApi(data.data);
  },

  async duplicate(id: string): Promise<RegraTarifaDinamica | undefined> {
    const { data } = await api.post(`/dynamic-fares/${id}/duplicate`);
    return ruleFromApi(data.data);
  },
};

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function findOverlap(horarios: FaixaHoraria[]): string | null {
  const sorted = [...horarios].sort((a, b) => toMinutes(a.horaInicio) - toMinutes(b.horaInicio));
  for (let i = 0; i < sorted.length - 1; i++) {
    const atual = sorted[i];
    const proximo = sorted[i + 1];
    if (toMinutes(proximo.horaInicio) < toMinutes(atual.horaFim)) {
      return `Sobreposição de horários: ${atual.horaInicio}–${atual.horaFim} conflita com ${proximo.horaInicio}–${proximo.horaFim}.`;
    }
  }
  return null;
}
