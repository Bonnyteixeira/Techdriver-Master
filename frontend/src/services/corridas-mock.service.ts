// Dados auxiliares do módulo Corridas sem suporte no backend ainda
// (agendamento de corridas e central de disputas/ocorrências). Mesmo padrão
// local/localStorage já usado em Motoristas, Passageiros, Veículos e Cercas
// Geográficas.

export type StatusAgendamento = "AGENDADA" | "CONFIRMADA" | "EM_EXECUCAO" | "FINALIZADA" | "CANCELADA";

export interface CorridaAgendada {
  id: string;
  tenantId?: string;
  data: string;
  hora: string;
  passageiroId: string;
  passageiroNome: string;
  origem: string;
  destino: string;
  categoria: string;
  status: StatusAgendamento;
  motoristaId?: string | null;
  motoristaNome?: string | null;
  criadoEm: string;
}

export type TipoOcorrencia =
  | "RECLAMACAO" | "COBRANCA_INDEVIDA" | "ROTA_DIVERGENTE"
  | "COMPORTAMENTO_INADEQUADO" | "OBJETO_PERDIDO" | "PROBLEMA_OPERACIONAL";

export type StatusOcorrencia = "ABERTA" | "EM_ANALISE" | "RESOLVIDA" | "ENCERRADA";

export interface Ocorrencia {
  id: string;
  tenantId?: string;
  corridaId: string;
  corridaCodigo: string;
  motoristaId?: string | null;
  motoristaNome?: string | null;
  passageiroId?: string | null;
  passageiroNome?: string | null;
  tipo: TipoOcorrencia;
  descricao: string;
  anexos: string[];
  status: StatusOcorrencia;
  criadoEm: string;
}

export interface ConfiguracoesModuloCorridas {
  permitirCorridasAgendadas: boolean;
  tempoMaximoEsperaMinutos: number;
  cancelamentoAutomatico: boolean;
  atualizacaoTempoReal: boolean;
  exibirRotas: boolean;
  exibirCoordenadas: boolean;
  salvarHistorico: boolean;
  salvarRotas: boolean;
  registrarAlteracoes: boolean;
}

const KEYS = {
  agendadas: "techdriver-corridas-agendadas",
  ocorrencias: "techdriver-corridas-ocorrencias",
  configuracoes: "techdriver-corridas-configuracoes",
};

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

/* ─── Corridas Agendadas (Tela 04) ──────────────────────────────────────── */

export const corridasAgendadasService = {
  async list(tenantId?: string): Promise<CorridaAgendada[]> {
    await delay();
    const all = readList<CorridaAgendada>(KEYS.agendadas);
    return tenantId ? all.filter((a) => !a.tenantId || a.tenantId === tenantId) : all;
  },
  async create(payload: Omit<CorridaAgendada, "id" | "criadoEm">): Promise<CorridaAgendada> {
    await delay();
    const nova: CorridaAgendada = { ...payload, id: genId("agendada"), criadoEm: new Date().toISOString() };
    const all = readList<CorridaAgendada>(KEYS.agendadas);
    all.unshift(nova);
    writeList(KEYS.agendadas, all);
    return nova;
  },
  async update(id: string, payload: Partial<CorridaAgendada>): Promise<CorridaAgendada | null> {
    await delay();
    const all = readList<CorridaAgendada>(KEYS.agendadas);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEYS.agendadas, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEYS.agendadas, readList<CorridaAgendada>(KEYS.agendadas).filter((a) => a.id !== id));
  },
};

/* ─── Disputas e Ocorrências (Tela 07) ─────────────────────────────────── */

export const ocorrenciasService = {
  async list(tenantId?: string): Promise<Ocorrencia[]> {
    await delay();
    const all = [...readList<Ocorrencia>(KEYS.ocorrencias)].sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
    return tenantId ? all.filter((o) => !o.tenantId || o.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Ocorrencia, "id" | "criadoEm">): Promise<Ocorrencia> {
    await delay();
    const nova: Ocorrencia = { ...payload, id: genId("ocorrencia"), criadoEm: new Date().toISOString() };
    const all = readList<Ocorrencia>(KEYS.ocorrencias);
    all.unshift(nova);
    writeList(KEYS.ocorrencias, all);
    return nova;
  },
  async updateStatus(id: string, status: StatusOcorrencia): Promise<Ocorrencia | null> {
    await delay();
    const all = readList<Ocorrencia>(KEYS.ocorrencias);
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEYS.ocorrencias, all);
    return all[idx];
  },
};

/* ─── Configurações (Tela 09) ──────────────────────────────────────────── */

const DEFAULT_CONFIG: ConfiguracoesModuloCorridas = {
  permitirCorridasAgendadas: true,
  tempoMaximoEsperaMinutos: 10,
  cancelamentoAutomatico: true,
  atualizacaoTempoReal: true,
  exibirRotas: true,
  exibirCoordenadas: false,
  salvarHistorico: true,
  salvarRotas: true,
  registrarAlteracoes: true,
};

export const configuracoesCorridasService = {
  async get(): Promise<ConfiguracoesModuloCorridas> {
    await delay();
    const raw = localStorage.getItem(KEYS.configuracoes);
    if (!raw) { localStorage.setItem(KEYS.configuracoes, JSON.stringify(DEFAULT_CONFIG)); return DEFAULT_CONFIG; }
    try { return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModuloCorridas; } catch { return DEFAULT_CONFIG; }
  },
  async update(payload: Partial<ConfiguracoesModuloCorridas>): Promise<ConfiguracoesModuloCorridas> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEYS.configuracoes, JSON.stringify(atualizado));
    return atualizado;
  },
};
