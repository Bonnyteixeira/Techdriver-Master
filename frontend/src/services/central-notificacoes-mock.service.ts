// Módulo Central de Notificações: criação, envio, agendamento, histórico,
// modelos e segmentações de campanhas Push para motoristas e passageiros. Não
// existe infraestrutura de push real no backend hoje — mesmo padrão local/
// localStorage já usado em Controladoria, Jurídico, Contabilidade e RH. O
// tamanho de audiência (destinatários) é sempre calculado a partir de dados
// reais (motoristas.service/passageiros.service) pelas telas; este arquivo só
// simula o que nenhum backend rastreia (entrega/abertura de push).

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

/* ─── Destinatários / Segmentação ────────────────────────────────────────── */

export type TipoDestinatario = "TODOS_USUARIOS" | "TODOS_MOTORISTAS" | "TODOS_PASSAGEIROS" | "MOTORISTAS" | "PASSAGEIROS" | "SEGMENTACAO_PERSONALIZADA";

export const TIPOS_DESTINATARIO: { value: TipoDestinatario; label: string }[] = [
  { value: "TODOS_USUARIOS", label: "Todos os Usuários" },
  { value: "TODOS_MOTORISTAS", label: "Todos os Motoristas" },
  { value: "TODOS_PASSAGEIROS", label: "Todos os Passageiros" },
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "PASSAGEIROS", label: "Passageiros" },
  { value: "SEGMENTACAO_PERSONALIZADA", label: "Segmentação Personalizada" },
];

export interface CriteriosSegmentacao {
  franquiaIds: string[];
  cidades: string[];
  categorias: string[];
  publico: "MOTORISTAS" | "PASSAGEIROS" | "AMBOS";
  status: "ATIVOS" | "INATIVOS" | "TODOS";
  cadastradoApos: string | null;
  faixaUtilizacaoMin: number | null;
  faixaUtilizacaoMax: number | null;
}

export const criteriosVazios = (): CriteriosSegmentacao => ({
  franquiaIds: [], cidades: [], categorias: [], publico: "AMBOS", status: "TODOS",
  cadastradoApos: null, faixaUtilizacaoMin: null, faixaUtilizacaoMax: null,
});

/* ─── Cálculo de métricas simuladas (base sempre real) ───────────────────── */

export function calcularMetricasEnvio(destinatarios: number): { entregues: number; abertos: number; falhas: number } {
  const entregues = Math.round(destinatarios * 0.96);
  const abertos = Math.round(entregues * 0.42);
  const falhas = destinatarios - entregues;
  return { entregues, abertos, falhas };
}

/* ─── Notificações (envios/agendamentos) ─────────────────────────────────── */

export type TipoEnvio = "AGORA" | "AGENDADO";
export type StatusNotificacao = "AGENDADA" | "EM_PROCESSAMENTO" | "CONCLUIDA" | "CANCELADA";

export interface Notificacao {
  id: string;
  tenantId: string;
  titulo: string;
  mensagem: string;
  imagem: string | null;
  imagemNome: string | null;
  urlDestino: string | null;
  tipoEnvio: TipoEnvio;
  dataAgendada: string | null;
  horaAgendada: string | null;
  destinatarioTipo: TipoDestinatario;
  segmentacaoNome: string | null;
  criterios: CriteriosSegmentacao | null;
  status: StatusNotificacao;
  destinatariosCount: number;
  entreguesCount: number;
  abertosCount: number;
  falhasCount: number;
  criadoEm: string;
  enviadoEm: string | null;
}

const KEY_NOTIFICACOES = "techdriver-central-notificacoes-envios";

export const notificacoesService = {
  async list(tenantId?: string): Promise<Notificacao[]> {
    await delay();
    const all = readList<Notificacao>(KEY_NOTIFICACOES);
    return (tenantId ? all.filter((n) => n.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<Notificacao, "id" | "criadoEm" | "status" | "entreguesCount" | "abertosCount" | "falhasCount" | "enviadoEm">): Promise<Notificacao> {
    await delay();
    const agora = new Date().toISOString();
    const enviaAgora = payload.tipoEnvio === "AGORA";
    const metricas = enviaAgora ? calcularMetricasEnvio(payload.destinatariosCount) : { entregues: 0, abertos: 0, falhas: 0 };
    const novo: Notificacao = {
      ...payload,
      id: genId("notif"),
      criadoEm: agora,
      status: enviaAgora ? "CONCLUIDA" : "AGENDADA",
      entreguesCount: metricas.entregues,
      abertosCount: metricas.abertos,
      falhasCount: metricas.falhas,
      enviadoEm: enviaAgora ? agora : null,
    };
    const all = readList<Notificacao>(KEY_NOTIFICACOES);
    all.unshift(novo);
    writeList(KEY_NOTIFICACOES, all);
    return novo;
  },
  async update(id: string, payload: Partial<Pick<Notificacao, "titulo" | "mensagem" | "imagem" | "imagemNome" | "urlDestino" | "dataAgendada" | "horaAgendada">>): Promise<Notificacao | null> {
    await delay();
    const all = readList<Notificacao>(KEY_NOTIFICACOES);
    const idx = all.findIndex((n) => n.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_NOTIFICACOES, all);
    return all[idx];
  },
  async cancelar(id: string): Promise<Notificacao | null> {
    await delay();
    const all = readList<Notificacao>(KEY_NOTIFICACOES);
    const idx = all.findIndex((n) => n.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: "CANCELADA" };
    writeList(KEY_NOTIFICACOES, all);
    return all[idx];
  },
  async reenviar(id: string): Promise<Notificacao | null> {
    await delay();
    const all = readList<Notificacao>(KEY_NOTIFICACOES);
    const original = all.find((n) => n.id === id);
    if (!original) return null;
    const agora = new Date().toISOString();
    const metricas = calcularMetricasEnvio(original.destinatariosCount);
    const novo: Notificacao = {
      ...original,
      id: genId("notif"),
      criadoEm: agora,
      tipoEnvio: "AGORA",
      dataAgendada: null,
      horaAgendada: null,
      status: "CONCLUIDA",
      enviadoEm: agora,
      entreguesCount: metricas.entregues,
      abertosCount: metricas.abertos,
      falhasCount: metricas.falhas,
    };
    all.unshift(novo);
    writeList(KEY_NOTIFICACOES, all);
    return novo;
  },
};

/* ─── Modelos ─────────────────────────────────────────────────────────────── */

export const CATEGORIAS_MODELO = ["Promoção", "Campanha", "Comunicado", "Aviso Operacional", "Atualização do Sistema"] as const;
export type CategoriaModelo = typeof CATEGORIAS_MODELO[number];

export interface ModeloNotificacao {
  id: string;
  tenantId: string;
  nome: string;
  categoria: CategoriaModelo;
  titulo: string;
  mensagem: string;
  imagem: string | null;
  imagemNome: string | null;
  criadoEm: string;
}

const KEY_MODELOS = "techdriver-central-notificacoes-modelos";

export const modelosService = {
  async list(tenantId?: string): Promise<ModeloNotificacao[]> {
    await delay();
    const all = readList<ModeloNotificacao>(KEY_MODELOS);
    return tenantId ? all.filter((m) => m.tenantId === tenantId) : all;
  },
  async create(payload: Omit<ModeloNotificacao, "id" | "criadoEm">): Promise<ModeloNotificacao> {
    await delay();
    const novo: ModeloNotificacao = { ...payload, id: genId("mod"), criadoEm: new Date().toISOString() };
    const all = readList<ModeloNotificacao>(KEY_MODELOS);
    all.unshift(novo);
    writeList(KEY_MODELOS, all);
    return novo;
  },
  async remove(id: string): Promise<void> {
    await delay();
    const all = readList<ModeloNotificacao>(KEY_MODELOS);
    writeList(KEY_MODELOS, all.filter((m) => m.id !== id));
  },
};

/* ─── Segmentações ────────────────────────────────────────────────────────── */

export interface Segmentacao {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string;
  criterios: CriteriosSegmentacao;
  criadoEm: string;
}

const KEY_SEGMENTACOES = "techdriver-central-notificacoes-segmentacoes";

export const segmentacoesService = {
  async list(tenantId?: string): Promise<Segmentacao[]> {
    await delay();
    const all = readList<Segmentacao>(KEY_SEGMENTACOES);
    return tenantId ? all.filter((s) => s.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Segmentacao, "id" | "criadoEm">): Promise<Segmentacao> {
    await delay();
    const novo: Segmentacao = { ...payload, id: genId("seg"), criadoEm: new Date().toISOString() };
    const all = readList<Segmentacao>(KEY_SEGMENTACOES);
    all.unshift(novo);
    writeList(KEY_SEGMENTACOES, all);
    return novo;
  },
  async remove(id: string): Promise<void> {
    await delay();
    const all = readList<Segmentacao>(KEY_SEGMENTACOES);
    writeList(KEY_SEGMENTACOES, all.filter((s) => s.id !== id));
  },
};

/* ─── Configurações / Integração ─────────────────────────────────────────── */

export type ProviderNotificacao = "FCM" | "ONESIGNAL";
export type StatusIntegracaoNotif = "CONECTADA" | "NAO_TESTADA" | "ERRO";

export interface ConfiguracoesNotificacoes {
  provider: ProviderNotificacao;
  apiKey: string;
  status: StatusIntegracaoNotif;
  ultimoTeste: string | null;
  ultimaSincronizacao: string | null;
}

const KEY_CONFIG = "techdriver-central-notificacoes-config";

const DEFAULT_CONFIG: ConfiguracoesNotificacoes = {
  provider: "FCM",
  apiKey: "",
  status: "NAO_TESTADA",
  ultimoTeste: null,
  ultimaSincronizacao: null,
};

export const configuracoesNotificacoesService = {
  async get(): Promise<ConfiguracoesNotificacoes> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG);
    if (!raw) return DEFAULT_CONFIG;
    try { return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesNotificacoes; } catch { return DEFAULT_CONFIG; }
  },
  async update(payload: Partial<ConfiguracoesNotificacoes>): Promise<ConfiguracoesNotificacoes> {
    await delay();
    const atual = await configuracoesNotificacoesService.get();
    const novo = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG, JSON.stringify(novo));
    return novo;
  },
  async testarIntegracao(): Promise<ConfiguracoesNotificacoes> {
    await delay();
    const atual = await configuracoesNotificacoesService.get();
    const agora = new Date().toISOString();
    const novo: ConfiguracoesNotificacoes = {
      ...atual,
      status: atual.apiKey.trim().length >= 8 ? "CONECTADA" : "ERRO",
      ultimoTeste: agora,
      ultimaSincronizacao: atual.apiKey.trim().length >= 8 ? agora : atual.ultimaSincronizacao,
    };
    localStorage.setItem(KEY_CONFIG, JSON.stringify(novo));
    return novo;
  },
};
