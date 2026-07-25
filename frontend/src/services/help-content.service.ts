import api from "./api";

export type HelpContentStatus = "ATIVO" | "INATIVO";

export interface HelpContent {
  id: string;
  codigo: string;
  modulo: string;
  subpagina?: string | null;
  campo?: string | null;
  titulo: string;
  descricao: string;
  exemplo?: string | null;
  impacto?: string | null;
  boasPraticas?: string | null;
  observacoes?: string | null;
  status: HelpContentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface HelpContentVersion {
  id: string;
  helpContentId: string;
  userId?: string | null;
  conteudoAnterior: Record<string, unknown>;
  conteudoNovo: Record<string, unknown>;
  createdAt: string;
}

export interface CreateHelpContentPayload {
  codigo: string;
  modulo: string;
  subpagina?: string;
  campo?: string;
  titulo: string;
  descricao: string;
  exemplo?: string;
  impacto?: string;
  boasPraticas?: string;
  observacoes?: string;
  status?: HelpContentStatus;
}

export type UpdateHelpContentPayload = Partial<Omit<CreateHelpContentPayload, "codigo">>;

export interface ListHelpContentFilters {
  modulo?: string;
  subpagina?: string;
  campo?: string;
  status?: HelpContentStatus;
  from?: string;
  to?: string;
}

// TGHS — TechDriver Global Help System. Leitura liberada a qualquer usuário
// autenticado; escrita restrita à Matriz (guard real no backend, não só UI).
export const helpContentService = {
  async list(filters?: ListHelpContentFilters): Promise<HelpContent[]> {
    const { data } = await api.get("/help-content", { params: filters });
    return data.data ?? [];
  },
  async get(id: string): Promise<HelpContent> {
    const { data } = await api.get(`/help-content/${id}`);
    return data.data;
  },
  async versions(id: string): Promise<HelpContentVersion[]> {
    const { data } = await api.get(`/help-content/${id}/versions`);
    return data.data ?? [];
  },
  async create(payload: CreateHelpContentPayload): Promise<HelpContent> {
    const { data } = await api.post("/help-content", payload);
    return data.data;
  },
  async update(id: string, payload: UpdateHelpContentPayload): Promise<HelpContent> {
    const { data } = await api.patch(`/help-content/${id}`, payload);
    return data.data;
  },
  async activate(id: string): Promise<HelpContent> {
    const { data } = await api.patch(`/help-content/${id}/activate`);
    return data.data;
  },
  async deactivate(id: string): Promise<HelpContent> {
    const { data } = await api.patch(`/help-content/${id}/deactivate`);
    return data.data;
  },
};
