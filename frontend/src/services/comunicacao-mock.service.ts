// Dados auxiliares da Central de Comunicação sem suporte no backend ainda.
// Conversas, mensagens (texto/imagem/arquivo), grupos, digitação em tempo real,
// presença online/offline e contagem de não lidas são 100% reais (módulo
// messaging + WebSocket). O que falta:
//  - Comunicados oficiais: não existe essa entidade no backend — mensagens são
//    conversas 1:1/grupo, não um canal de "publicação" com categoria/anexo.
//  - Status manual "Ausente"/"Ocupado": o backend só sabe conectado/desconectado
//    (usado como "Online"/"Offline"); os outros dois são uma preferência local.
//  - Configurações do módulo: sem endpoint próprio — localStorage.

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

/* ─── Comunicados Oficiais ───────────────────────────────────────────────── */

export type CategoriaComunicado = "Atualizações" | "Operações" | "Financeiro" | "Marketing" | "Tecnologia" | "Treinamentos" | "Expansão";

export interface Comunicado {
  id: string;
  titulo: string;
  categoria: CategoriaComunicado;
  descricao: string;
  imagemUrl?: string | null;
  anexoUrl?: string | null;
  anexoNome?: string | null;
  autorId: string;
  autorNome: string;
  dataPublicacao: string;
  criadoEm: string;
}

const KEY_COMUNICADOS = "techdriver-comunicacao-comunicados";

export const comunicadosService = {
  async list(): Promise<Comunicado[]> {
    await delay();
    return [...readList<Comunicado>(KEY_COMUNICADOS)].sort((a, b) => new Date(b.dataPublicacao).getTime() - new Date(a.dataPublicacao).getTime());
  },
  async create(payload: Omit<Comunicado, "id" | "criadoEm">): Promise<Comunicado> {
    await delay();
    const novo: Comunicado = { ...payload, id: genId("comunicado"), criadoEm: new Date().toISOString() };
    const all = readList<Comunicado>(KEY_COMUNICADOS);
    all.unshift(novo);
    writeList(KEY_COMUNICADOS, all);
    return novo;
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_COMUNICADOS, readList<Comunicado>(KEY_COMUNICADOS).filter((c) => c.id !== id));
  },
};

/* ─── Status manual (Ausente / Ocupado) — sobreposto ao online/offline real ─ */

export type StatusManual = "DISPONIVEL" | "AUSENTE" | "OCUPADO";
const KEY_STATUS_MANUAL = "techdriver-comunicacao-status-manual";

export function getStatusManual(): StatusManual {
  return (localStorage.getItem(KEY_STATUS_MANUAL) as StatusManual) || "DISPONIVEL";
}
export function setStatusManual(status: StatusManual): void {
  localStorage.setItem(KEY_STATUS_MANUAL, status);
}

/* ─── Configurações do módulo ───────────────────────────────────────────── */

export interface ConfiguracoesComunicacao {
  permitirEntreFranquias: boolean;
  permitirAudios: boolean;
  permitirImagens: boolean;
  permitirArquivos: boolean;
  notificacoesTempoReal: boolean;
  somNotificacao: boolean;
  alertasPrioritarios: boolean;
  tempoArmazenamentoDias: number;
  limiteArquivosPorConversa: number;
  limiteUploadMb: number;
}

const DEFAULT_CONFIG: ConfiguracoesComunicacao = {
  permitirEntreFranquias: true,
  permitirAudios: true,
  permitirImagens: true,
  permitirArquivos: true,
  notificacoesTempoReal: true,
  somNotificacao: true,
  alertasPrioritarios: true,
  tempoArmazenamentoDias: 365,
  limiteArquivosPorConversa: 500,
  limiteUploadMb: 10,
};

const KEY_CONFIG = "techdriver-comunicacao-configuracoes";

export const configuracoesComunicacaoService = {
  async get(): Promise<ConfiguracoesComunicacao> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG, JSON.stringify(DEFAULT_CONFIG));
      return DEFAULT_CONFIG;
    }
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesComunicacao;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesComunicacao>): Promise<ConfiguracoesComunicacao> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG, JSON.stringify(atualizado));
    return atualizado;
  },
};

/* ─── Permissões de grupo (overlay local — Conversation não tem esse campo) ─ */

export type PermissaoGrupo = "TODOS" | "ADMINS" | "LEITURA";
const KEY_PERMISSOES = "techdriver-comunicacao-permissoes-grupo";

export function getPermissaoGrupo(conversationId: string): PermissaoGrupo {
  const map = readList<Record<string, PermissaoGrupo>>(KEY_PERMISSOES)[0] ?? {};
  return map[conversationId] ?? "TODOS";
}
export function setPermissaoGrupo(conversationId: string, permissao: PermissaoGrupo): void {
  const map = readList<Record<string, PermissaoGrupo>>(KEY_PERMISSOES)[0] ?? {};
  map[conversationId] = permissao;
  writeList(KEY_PERMISSOES, [map]);
}

/* ─── Grupos corporativos padrão ─────────────────────────────────────────── */

export const GRUPOS_PADRAO = [
  { nome: "🏢 Rede TechDriver", descricao: "Canal geral com toda a rede." },
  { nome: "📢 Franqueados", descricao: "Comunicação com todos os franqueados." },
  { nome: "📢 Operações", descricao: "Departamento de Operações." },
  { nome: "📢 Financeiro", descricao: "Departamento Financeiro." },
  { nome: "📢 Expansão", descricao: "Departamento de Expansão." },
  { nome: "📢 Marketing", descricao: "Departamento de Marketing." },
  { nome: "📢 Tecnologia", descricao: "Departamento de Tecnologia." },
  { nome: "📢 Suporte Técnico", descricao: "Departamento de Suporte Técnico." },
] as const;
