// Dados do módulo Central de Suporte que ainda não têm suporte no backend
// (SLA configurável por categoria, overlay de equipe de suporte, base de
// conhecimento, FAQ e a auditoria do próprio módulo). Chamados/Solicitações/
// Incidentes e o chat interno são 100% reais — ver `services/support.service.ts`
// (backend/src/support/*). Tudo aqui é local/localStorage, mesmo padrão dos
// módulos Segurança e Marketing & Promoções.

import { TicketCategory } from "./support.service";

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readList<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try { return JSON.parse(raw) as T[]; } catch { return []; }
}

function writeList<T>(key: string, list: T[]): void {
  localStorage.setItem(key, JSON.stringify(list));
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

/* ─── Auditoria (log central do módulo) ─────────────────────────────────── */

export interface LogAuditoriaSuporte {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const KEY_AUDITORIA = "techdriver-suporte-auditoria";

export function registrarAuditoriaSuporte(entry: Omit<LogAuditoriaSuporte, "id" | "dataHora">): void {
  const all = readList<LogAuditoriaSuporte>(KEY_AUDITORIA);
  all.unshift({ ...entry, id: genId("audsup"), dataHora: new Date().toISOString() });
  writeList(KEY_AUDITORIA, all);
}

export const auditoriaSuporteService = {
  async list(tenantId?: string): Promise<LogAuditoriaSuporte[]> {
    await delay();
    const all = readList<LogAuditoriaSuporte>(KEY_AUDITORIA);
    return (tenantId ? all.filter((l) => l.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
};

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
  tenantId: string;
  categoria: TicketCategory;
  tempoRespostaHoras: number;
  tempoResolucaoHoras: number;
  ativo: boolean;
}

const KEY_SLA = "techdriver-suporte-sla";

const SLA_PADRAO = (tenantId: string, categoria: TicketCategory): SlaConfig => {
  const padroes: Record<TicketCategory, { resposta: number; resolucao: number }> = {
    TECNICO: { resposta: 4, resolucao: 24 },
    FINANCEIRO: { resposta: 4, resolucao: 24 },
    OPERACIONAL: { resposta: 2, resolucao: 8 },
    JURIDICO: { resposta: 8, resolucao: 48 },
    MARKETING: { resposta: 8, resolucao: 48 },
    OUTRO: { resposta: 8, resolucao: 24 },
  };
  return { tenantId, categoria, tempoRespostaHoras: padroes[categoria].resposta, tempoResolucaoHoras: padroes[categoria].resolucao, ativo: true };
};

export const slaConfigService = {
  async list(tenantId: string): Promise<SlaConfig[]> {
    await delay();
    const all = readList<SlaConfig>(KEY_SLA).filter((s) => s.tenantId === tenantId);
    return CATEGORIAS_TICKET.map((c) => all.find((s) => s.categoria === c.value) ?? SLA_PADRAO(tenantId, c.value));
  },
  async update(config: SlaConfig, autor: string): Promise<SlaConfig> {
    await delay();
    const all = readList<SlaConfig>(KEY_SLA);
    const idx = all.findIndex((s) => s.tenantId === config.tenantId && s.categoria === config.categoria);
    if (idx === -1) all.push(config); else all[idx] = config;
    writeList(KEY_SLA, all);
    registrarAuditoriaSuporte({ tenantId: config.tenantId, autor, acao: `Atualização de SLA (${config.categoria})`, modulo: "SLA", registroAfetado: config.categoria });
    return config;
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

const KEY_EQUIPE = "techdriver-suporte-equipe";

export const equipeSuporteService = {
  async list(tenantId?: string): Promise<EquipeOverlay[]> {
    await delay();
    const all = readList<EquipeOverlay>(KEY_EQUIPE);
    return tenantId ? all.filter((e) => e.tenantId === tenantId) : all;
  },
  async upsert(tenantId: string, funcionarioId: string, area: AreaSuporte, disponivel: boolean, autor: string): Promise<EquipeOverlay> {
    await delay();
    const all = readList<EquipeOverlay>(KEY_EQUIPE);
    const idx = all.findIndex((e) => e.funcionarioId === funcionarioId);
    let registro: EquipeOverlay;
    if (idx === -1) {
      registro = { id: genId("equipe"), tenantId, funcionarioId, area, disponivel };
      all.unshift(registro);
    } else {
      registro = { ...all[idx], area, disponivel };
      all[idx] = registro;
    }
    writeList(KEY_EQUIPE, all);
    registrarAuditoriaSuporte({ tenantId, autor, acao: "Atualização de Equipe de Suporte", modulo: "Equipes", registroAfetado: funcionarioId });
    return registro;
  },
  async remove(funcionarioId: string, tenantId: string, autor: string): Promise<void> {
    await delay();
    const all = readList<EquipeOverlay>(KEY_EQUIPE);
    writeList(KEY_EQUIPE, all.filter((e) => e.funcionarioId !== funcionarioId));
    registrarAuditoriaSuporte({ tenantId, autor, acao: "Remoção da Equipe de Suporte", modulo: "Equipes", registroAfetado: funcionarioId });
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
  tenantId: string;
  titulo: string;
  categoria: CategoriaConhecimento;
  conteudo: string;
  tags: string[];
  status: StatusArtigo;
  autor: string;
  createdAt: string;
  updatedAt: string;
}

const KEY_ARTIGOS = "techdriver-suporte-base-conhecimento";

export const baseConhecimentoService = {
  async list(tenantId?: string): Promise<ArtigoConhecimento[]> {
    await delay();
    const all = readList<ArtigoConhecimento>(KEY_ARTIGOS);
    return (tenantId ? all.filter((a) => a.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  },
  async create(payload: Omit<ArtigoConhecimento, "id" | "createdAt" | "updatedAt">): Promise<ArtigoConhecimento> {
    await delay();
    const agora = new Date().toISOString();
    const novo: ArtigoConhecimento = { ...payload, id: genId("art"), createdAt: agora, updatedAt: agora };
    const all = readList<ArtigoConhecimento>(KEY_ARTIGOS);
    all.unshift(novo);
    writeList(KEY_ARTIGOS, all);
    registrarAuditoriaSuporte({ tenantId: novo.tenantId, autor: novo.autor, acao: "Criação de Artigo", modulo: "Base de Conhecimento", registroAfetado: novo.titulo });
    return novo;
  },
  async update(id: string, payload: Partial<ArtigoConhecimento>, autor: string): Promise<ArtigoConhecimento | null> {
    await delay();
    const all = readList<ArtigoConhecimento>(KEY_ARTIGOS);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload, updatedAt: new Date().toISOString() };
    writeList(KEY_ARTIGOS, all);
    registrarAuditoriaSuporte({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Artigo", modulo: "Base de Conhecimento", registroAfetado: all[idx].titulo });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<ArtigoConhecimento>(KEY_ARTIGOS);
    const alvo = all.find((a) => a.id === id);
    writeList(KEY_ARTIGOS, all.filter((a) => a.id !== id));
    if (alvo) registrarAuditoriaSuporte({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Artigo", modulo: "Base de Conhecimento", registroAfetado: alvo.titulo });
  },
};

/* ─── FAQ ────────────────────────────────────────────────────────────────── */

export interface FaqItem {
  id: string;
  tenantId: string;
  pergunta: string;
  resposta: string;
  categoria: CategoriaConhecimento;
  ordem: number;
  createdAt: string;
}

const KEY_FAQ = "techdriver-suporte-faq";

export const faqService = {
  async list(tenantId?: string): Promise<FaqItem[]> {
    await delay();
    const all = readList<FaqItem>(KEY_FAQ);
    return (tenantId ? all.filter((f) => f.tenantId === tenantId) : all).sort((a, b) => a.ordem - b.ordem);
  },
  async create(payload: Omit<FaqItem, "id" | "createdAt">, autor: string): Promise<FaqItem> {
    await delay();
    const novo: FaqItem = { ...payload, id: genId("faq"), createdAt: new Date().toISOString() };
    const all = readList<FaqItem>(KEY_FAQ);
    all.push(novo);
    writeList(KEY_FAQ, all);
    registrarAuditoriaSuporte({ tenantId: novo.tenantId, autor, acao: "Criação de FAQ", modulo: "FAQ", registroAfetado: novo.pergunta });
    return novo;
  },
  async update(id: string, payload: Partial<FaqItem>, autor: string): Promise<FaqItem | null> {
    await delay();
    const all = readList<FaqItem>(KEY_FAQ);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_FAQ, all);
    registrarAuditoriaSuporte({ tenantId: all[idx].tenantId, autor, acao: "Alteração de FAQ", modulo: "FAQ", registroAfetado: all[idx].pergunta });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<FaqItem>(KEY_FAQ);
    const alvo = all.find((f) => f.id === id);
    writeList(KEY_FAQ, all.filter((f) => f.id !== id));
    if (alvo) registrarAuditoriaSuporte({ tenantId: alvo.tenantId, autor, acao: "Exclusão de FAQ", modulo: "FAQ", registroAfetado: alvo.pergunta });
  },
};
