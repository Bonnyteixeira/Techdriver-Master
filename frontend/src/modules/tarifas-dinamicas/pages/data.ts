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

export interface FaixaHoraria {
  id: string;
  horaInicio: string;
  horaFim: string;
  percentual: number;
}

export type TipoAplicacao = 'Todas' | 'Especificas';

export interface RegraTarifaDinamica {
  id: string;
  nome: string;
  descricao: string;
  status: 'Ativo' | 'Inativo';
  dias: DiaSemana[];
  horarios: FaixaHoraria[];
  aplicacao: TipoAplicacao;
  categoriasIds: string[];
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
    horarios: row.horarios ?? [],
    aplicacao: row.aplicacao === "ESPECIFICAS" ? "Especificas" : "Todas",
    categoriasIds: row.categoriasIds ?? [],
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
    horarios: rule.horarios,
    aplicacao: rule.aplicacao === "Especificas" ? "ESPECIFICAS" : "TODAS",
    categoriasIds: rule.categoriasIds,
  };
}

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
