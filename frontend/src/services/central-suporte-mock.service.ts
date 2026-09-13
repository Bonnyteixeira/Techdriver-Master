// Gate Final Enterprise (2026-09): SLA, Equipes, Base de Conhecimento e FAQ
// migrados de localStorage para o backend real (backend/src/support-ops.*).
// O nome do arquivo ficou "mock" por histórico, mas todo o conteúdo abaixo
// chama a API real via `api` — mesmo padrão já usado em outros módulos
// migrados desta plataforma (Central de Notificações, Central de Comunicação
// etc.), preservando as mesmas assinaturas exportadas pra nenhuma tela
// precisar mudar.
import api from "./api";
import { TicketCategory } from "./support.service";

/* ─── SLA por categoria ──────────────────────────────────────────────────── */

export const CATEGORIAS_TICKET: { value: TicketCategory; label: string }[] = [
  { value: "TECNICO", label: "Suporte Técnico" },
  { value: "FINANCEIRO", label: "Suporte Financeiro" },
  { value: "OPERACIONAL", label: "Suporte Operacional" },
  { value: "JURIDICO", label: "Suporte Jurídico" },
  { value: "MARKETING", label: "Suporte Comercial" },
  { value: "OUTRO", label: "Outros" },
];

export interface SlaConfig {
  tenantId: string | null;
  categoria: TicketCategory;
  tempoRespostaHoras: number;
  tempoResolucaoHoras: number;
  ativo: boolean;
}

export const slaConfigService = {
  async list(tenantId?: string | null): Promise<SlaConfig[]> {
    const { data } = await api.get("/support/sla-configs", tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async update(config: SlaConfig): Promise<SlaConfig> {
    const { data } = await api.post(
      "/support/sla-configs",
      { categoria: config.categoria, tempoRespostaHoras: config.tempoRespostaHoras, tempoResolucaoHoras: config.tempoResolucaoHoras, ativo: config.ativo },
      { params: { tenantId: config.tenantId ?? undefined } },
    );
    return data.data;
  },
};

/* ─── Equipes (overlay sobre funcionários do RH) ────────────────────────── */

export type AreaSuporte = "TECNOLOGIA" | "FINANCEIRO" | "JURIDICO" | "COMERCIAL" | "OPERACIONAL" | "CONTABILIDADE";

export const AREAS_SUPORTE: { value: AreaSuporte; label: string }[] = [
  { value: "TECNOLOGIA", label: "Tecnologia" },
  { value: "FINANCEIRO", label: "Financeiro" },
  { value: "JURIDICO", label: "Jurídico" },
  { value: "COMERCIAL", label: "Comercial" },
  { value: "OPERACIONAL", label: "Operacional" },
  { value: "CONTABILIDADE", label: "Contabilidade" },
];

export interface EquipeOverlay {
  id: string;
  tenantId: string;
  funcionarioId: string;
  area: AreaSuporte;
  disponivel: boolean;
}

export const equipeSuporteService = {
  async list(tenantId?: string): Promise<EquipeOverlay[]> {
    const { data } = await api.get("/support/team-members", tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async upsert(tenantId: string, funcionarioId: string, area: AreaSuporte, disponivel: boolean): Promise<EquipeOverlay> {
    const { data } = await api.post("/support/team-members", { funcionarioId, area, disponivel }, { params: { tenantId } });
    return data.data;
  },
  async remove(funcionarioId: string): Promise<void> {
    await api.delete(`/support/team-members/${funcionarioId}`);
  },
};

/* ─── Base de Conhecimento ───────────────────────────────────────────────── */

export type CategoriaConhecimento = "MOTORISTAS" | "PASSAGEIROS" | "FRANQUIAS" | "FINANCEIRO" | "PAGAMENTOS" | "APLICATIVO" | "INTEGRACOES";

export const CATEGORIAS_CONHECIMENTO: { value: CategoriaConhecimento; label: string }[] = [
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "PASSAGEIROS", label: "Passageiros" },
  { value: "FRANQUIAS", label: "Franquias" },
  { value: "FINANCEIRO", label: "Financeiro" },
  { value: "PAGAMENTOS", label: "Pagamentos" },
  { value: "APLICATIVO", label: "Aplicativo" },
  { value: "INTEGRACOES", label: "Integrações" },
];

export type StatusArtigo = "RASCUNHO" | "PUBLICADO" | "ARQUIVADO";

export interface ArtigoConhecimento {
  id: string;
  tenantId: string | null;
  titulo: string;
  categoria: CategoriaConhecimento;
  conteudo: string;
  tags: string[];
  status: StatusArtigo;
  autor: string;
  createdAt: string;
  updatedAt: string;
}

export const baseConhecimentoService = {
  async list(tenantId?: string | null): Promise<ArtigoConhecimento[]> {
    const { data } = await api.get("/support/knowledge-articles", tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async create(payload: Omit<ArtigoConhecimento, "id" | "createdAt" | "updatedAt" | "autor">): Promise<ArtigoConhecimento> {
    const { data } = await api.post(
      "/support/knowledge-articles",
      { titulo: payload.titulo, categoria: payload.categoria, conteudo: payload.conteudo, tags: payload.tags, status: payload.status },
      { params: { tenantId: payload.tenantId ?? undefined } },
    );
    return data.data;
  },
  async update(id: string, payload: Partial<ArtigoConhecimento>): Promise<ArtigoConhecimento | null> {
    const { data } = await api.patch(`/support/knowledge-articles/${id}`, payload);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/support/knowledge-articles/${id}`);
  },
};

/* ─── FAQ ────────────────────────────────────────────────────────────────── */

export interface FaqItem {
  id: string;
  tenantId: string | null;
  pergunta: string;
  resposta: string;
  categoria: CategoriaConhecimento;
  ordem: number;
  createdAt: string;
}

export const faqService = {
  async list(tenantId?: string | null): Promise<FaqItem[]> {
    const { data } = await api.get("/support/faq-items", tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async create(payload: Omit<FaqItem, "id" | "createdAt" | "ordem">): Promise<FaqItem> {
    const { data } = await api.post(
      "/support/faq-items",
      { pergunta: payload.pergunta, resposta: payload.resposta, categoria: payload.categoria },
      { params: { tenantId: payload.tenantId ?? undefined } },
    );
    return data.data;
  },
  async update(id: string, payload: Partial<FaqItem>): Promise<FaqItem | null> {
    const { data } = await api.patch(`/support/faq-items/${id}`, payload);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/support/faq-items/${id}`);
  },
  async swapOrder(idA: string, idB: string): Promise<void> {
    await api.patch(`/support/faq-items/${idA}/swap/${idB}`);
  },
};
