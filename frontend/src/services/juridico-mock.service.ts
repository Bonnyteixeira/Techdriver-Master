// Módulo Jurídico & Contratos: central de governança jurídica e compliance da
// rede — contratos, licenças, autorizações, procurações, termos e políticas.
// Só "Contratos" tem entidade real (backend/src/contracts, estendida para
// caber o shape desta tela — ver migration 1700000023000). As outras 6
// sub-telas (licenças, autorizações, assinaturas, documentos, procurações,
// termos) não têm conceito equivalente no backend — continuam
// local/localStorage, mesmo padrão já usado em Recursos Humanos, Contabilidade
// e Controladoria.
import api from "./api";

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

/* ─── Status automático por vencimento (compartilhado) ──────────────────── */

export type StatusVencimento = "ATIVO" | "VENCENDO" | "VENCIDO";

/** Janela padrão de alerta "vencendo" — a mais ampla das configuradas (90 dias),
 *  refinável nas telas via `configuracoesJuridicoService`. */
export function calcularStatusVencimento(dataFinal: string | null | undefined, janelaDias = 90): StatusVencimento {
  if (!dataFinal) return "ATIVO";
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const fim = new Date(dataFinal); fim.setHours(0, 0, 0, 0);
  const diffDias = Math.floor((fim.getTime() - hoje.getTime()) / (24 * 3600 * 1000));
  if (diffDias < 0) return "VENCIDO";
  if (diffDias <= janelaDias) return "VENCENDO";
  return "ATIVO";
}

/* ─── Auditoria (log global do módulo) ───────────────────────────────────── */

export type AcaoAuditoria = "Criação" | "Edição" | "Download" | "Visualização" | "Exclusão" | "Assinatura";

export interface LogAuditoriaJuridica {
  id: string;
  tenantId: string;
  dataHora: string;
  autor: string;
  acao: AcaoAuditoria;
  modulo: string;
  registroAfetado: string;
}

const KEY_AUDITORIA = "techdriver-juridico-auditoria";

function registrarAuditoria(entry: Omit<LogAuditoriaJuridica, "id" | "dataHora">): void {
  const novo: LogAuditoriaJuridica = { ...entry, id: genId("audit"), dataHora: new Date().toISOString() };
  const all = readList<LogAuditoriaJuridica>(KEY_AUDITORIA);
  all.unshift(novo);
  writeList(KEY_AUDITORIA, all.slice(0, 500));
}

export const auditoriaJuridicaService = {
  async list(tenantId?: string): Promise<LogAuditoriaJuridica[]> {
    await delay();
    const all = readList<LogAuditoriaJuridica>(KEY_AUDITORIA);
    return (tenantId ? all.filter((a) => a.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
  registrar: registrarAuditoria,
};

/* ─── Contratos ───────────────────────────────────────────────────────────── */

export const TIPOS_CONTRATO = [
  "Contrato de Franquia", "Aditivo Contratual", "Renovação", "Distrato", "Contrato de Funcionário",
  "Contrato de Prestador", "Contrato de Fornecedor", "Contrato de Parceria", "Contrato Personalizado",
] as const;
export type TipoContrato = typeof TIPOS_CONTRATO[number];
export const VINCULACOES = ["Matriz", "Franquia", "Motorista", "Funcionário", "Fornecedor", "Parceiro"] as const;
export type Vinculacao = typeof VINCULACOES[number];

export interface Contrato {
  id: string;
  tenantId: string;
  titulo: string;
  tipoContrato: TipoContrato;
  numeroContrato?: string;
  categoria?: string;
  responsavel?: string;
  contratanteNome: string;
  contratadoNome: string;
  cpfCnpj?: string;
  telefone?: string;
  email?: string;
  dataInicial: string;
  dataFinal: string;
  renovacaoAutomatica: boolean;
  valorContratual?: number;
  periodicidade?: string;
  observacoes?: string;
  vinculacao: Vinculacao;
  vinculoNome?: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

function contratoFromApi(row: any): Contrato {
  return {
    id: row.id, tenantId: row.tenantId ?? "", titulo: row.title, tipoContrato: row.contractType,
    numeroContrato: row.numeroContrato ?? undefined, categoria: row.categoria ?? undefined, responsavel: row.responsavel ?? undefined,
    contratanteNome: row.contratanteNome ?? "", contratadoNome: row.contratadoNome,
    cpfCnpj: row.cpfCnpj ?? undefined, telefone: row.telefone ?? undefined, email: row.email ?? undefined,
    dataInicial: row.startsAt ? String(row.startsAt).slice(0, 10) : "", dataFinal: row.expiresAt ? String(row.expiresAt).slice(0, 10) : "",
    renovacaoAutomatica: !!row.renovacaoAutomatica,
    valorContratual: row.contractValue != null ? Number(row.contractValue) : undefined, periodicidade: row.periodicidade ?? undefined,
    observacoes: row.notes ?? undefined,
    vinculacao: row.vinculacao ?? "Matriz", vinculoNome: row.vinculoNome ?? undefined,
    arquivo: row.arquivoBase64 ?? null, arquivoNome: row.arquivoNome ?? null,
    criadoEm: row.createdAt,
  };
}

function contratoToApi(payload: Partial<Contrato>): Record<string, unknown> {
  return {
    title: payload.titulo, contractType: payload.tipoContrato,
    numeroContrato: payload.numeroContrato, categoria: payload.categoria, responsavel: payload.responsavel,
    contratanteNome: payload.contratanteNome, contratadoNome: payload.contratadoNome,
    cpfCnpj: payload.cpfCnpj, telefone: payload.telefone, email: payload.email,
    startsAt: payload.dataInicial, expiresAt: payload.dataFinal, renovacaoAutomatica: payload.renovacaoAutomatica,
    contractValue: payload.valorContratual, periodicidade: payload.periodicidade,
    notes: payload.observacoes, vinculacao: payload.vinculacao, vinculoNome: payload.vinculoNome,
    arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
  };
}

export const contratosService = {
  async list(tenantId?: string): Promise<Contrato[]> {
    const { data } = await api.get("/contracts", { params: { tenantId } });
    return (data.data ?? []).map(contratoFromApi);
  },
  async create(payload: Omit<Contrato, "id" | "criadoEm">, autor = "Sistema"): Promise<Contrato> {
    const { data } = await api.post("/contracts", { ...contratoToApi(payload), tenantId: payload.tenantId, status: "ATIVO" });
    const novo = contratoFromApi(data.data);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Contratos", registroAfetado: novo.titulo });
    return novo;
  },
  async update(id: string, payload: Partial<Contrato>, autor = "Sistema"): Promise<Contrato | null> {
    const { data } = await api.patch(`/contracts/${id}`, contratoToApi(payload));
    const atualizado = contratoFromApi(data.data);
    registrarAuditoria({ tenantId: atualizado.tenantId, autor, acao: "Edição", modulo: "Contratos", registroAfetado: atualizado.titulo });
    return atualizado;
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    const { data } = await api.get(`/contracts/${id}`);
    const alvo = contratoFromApi(data.data);
    await api.delete(`/contracts/${id}`);
    registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Contratos", registroAfetado: alvo.titulo });
  },
};

/* ─── Licenças ────────────────────────────────────────────────────────────── */

export interface Licenca {
  id: string;
  tenantId: string;
  nome: string;
  tipo: string;
  orgaoEmissor: string;
  numeroDocumento?: string;
  cidade: string;
  estado: string;
  vinculacao: "Matriz" | "Franquia";
  dataEmissao: string;
  dataValidade: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

const KEY_LICENCAS = "techdriver-juridico-licencas";

export const licencasService = {
  async list(tenantId?: string): Promise<Licenca[]> {
    await delay();
    const all = readList<Licenca>(KEY_LICENCAS);
    return tenantId ? all.filter((l) => l.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Licenca, "id" | "criadoEm">, autor = "Sistema"): Promise<Licenca> {
    await delay();
    const novo: Licenca = { ...payload, id: genId("lic"), criadoEm: new Date().toISOString() };
    const all = readList<Licenca>(KEY_LICENCAS);
    all.unshift(novo);
    writeList(KEY_LICENCAS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Licenças", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Licenca>, autor = "Sistema"): Promise<Licenca | null> {
    await delay();
    const all = readList<Licenca>(KEY_LICENCAS);
    const idx = all.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_LICENCAS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Edição", modulo: "Licenças", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Licenca>(KEY_LICENCAS);
    const alvo = all.find((l) => l.id === id);
    writeList(KEY_LICENCAS, all.filter((l) => l.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Licenças", registroAfetado: alvo.nome });
  },
};

/* ─── Autorizações ────────────────────────────────────────────────────────── */

export interface Autorizacao {
  id: string;
  tenantId: string;
  nome: string;
  numero?: string;
  orgaoEmissor: string;
  validade: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

const KEY_AUTORIZACOES = "techdriver-juridico-autorizacoes";

export const autorizacoesService = {
  async list(tenantId?: string): Promise<Autorizacao[]> {
    await delay();
    const all = readList<Autorizacao>(KEY_AUTORIZACOES);
    return tenantId ? all.filter((a) => a.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Autorizacao, "id" | "criadoEm">, autor = "Sistema"): Promise<Autorizacao> {
    await delay();
    const novo: Autorizacao = { ...payload, id: genId("aut"), criadoEm: new Date().toISOString() };
    const all = readList<Autorizacao>(KEY_AUTORIZACOES);
    all.unshift(novo);
    writeList(KEY_AUTORIZACOES, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Autorizações", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Autorizacao>, autor = "Sistema"): Promise<Autorizacao | null> {
    await delay();
    const all = readList<Autorizacao>(KEY_AUTORIZACOES);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_AUTORIZACOES, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Edição", modulo: "Autorizações", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Autorizacao>(KEY_AUTORIZACOES);
    const alvo = all.find((a) => a.id === id);
    writeList(KEY_AUTORIZACOES, all.filter((a) => a.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Autorizações", registroAfetado: alvo.nome });
  },
};

/* ─── Assinaturas (estrutura preparada p/ assinatura eletrônica) ─────────── */

export type StatusAssinatura = "AGUARDANDO" | "ASSINADO" | "RECUSADO" | "CANCELADO";

export interface Assinatura {
  id: string;
  tenantId: string;
  documentoNome: string;
  assinanteNome: string;
  assinanteEmail: string;
  dataEnvio: string;
  validade?: string;
  status: StatusAssinatura;
  criadoEm: string;
}

const KEY_ASSINATURAS = "techdriver-juridico-assinaturas";

export const assinaturasService = {
  async list(tenantId?: string): Promise<Assinatura[]> {
    await delay();
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    return tenantId ? all.filter((a) => a.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Assinatura, "id" | "criadoEm">, autor = "Sistema"): Promise<Assinatura> {
    await delay();
    const novo: Assinatura = { ...payload, id: genId("sig"), criadoEm: new Date().toISOString() };
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    all.unshift(novo);
    writeList(KEY_ASSINATURAS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Assinaturas", registroAfetado: novo.documentoNome });
    return novo;
  },
  async updateStatus(id: string, status: StatusAssinatura, autor = "Sistema"): Promise<Assinatura | null> {
    await delay();
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_ASSINATURAS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Assinatura", modulo: "Assinaturas", registroAfetado: all[idx].documentoNome });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    const alvo = all.find((a) => a.id === id);
    writeList(KEY_ASSINATURAS, all.filter((a) => a.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Assinaturas", registroAfetado: alvo.documentoNome });
  },
};

/* ─── Documentos Jurídicos ────────────────────────────────────────────────── */

export const CATEGORIAS_DOCUMENTO_JURIDICO = ["Contratos", "Licenças", "Autorizações", "Atas", "Certidões", "Regulamentos", "Processos", "Outros"] as const;
export type CategoriaDocumentoJuridico = string;

export interface DocumentoJuridico {
  id: string;
  tenantId: string;
  titulo: string;
  categoria: CategoriaDocumentoJuridico;
  arquivo: string;
  arquivoNome: string;
  data: string;
  responsavel?: string;
  observacoes?: string;
  criadoEm: string;
}

const KEY_DOCUMENTOS = "techdriver-juridico-documentos";

export const documentosJuridicosService = {
  async list(tenantId?: string): Promise<DocumentoJuridico[]> {
    await delay();
    const all = readList<DocumentoJuridico>(KEY_DOCUMENTOS);
    return (tenantId ? all.filter((d) => d.tenantId === tenantId) : all).sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<DocumentoJuridico, "id" | "criadoEm">, autor = "Sistema"): Promise<DocumentoJuridico> {
    await delay();
    const novo: DocumentoJuridico = { ...payload, id: genId("doc"), criadoEm: new Date().toISOString() };
    const all = readList<DocumentoJuridico>(KEY_DOCUMENTOS);
    all.unshift(novo);
    writeList(KEY_DOCUMENTOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Documentos Jurídicos", registroAfetado: novo.titulo });
    return novo;
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<DocumentoJuridico>(KEY_DOCUMENTOS);
    const alvo = all.find((d) => d.id === id);
    writeList(KEY_DOCUMENTOS, all.filter((d) => d.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Documentos Jurídicos", registroAfetado: alvo.titulo });
  },
};

/* ─── Procurações ─────────────────────────────────────────────────────────── */

export interface Procuracao {
  id: string;
  tenantId: string;
  titulo: string;
  outorgante: string;
  outorgado: string;
  dataInicial: string;
  dataFinal: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

const KEY_PROCURACOES = "techdriver-juridico-procuracoes";

export const procuracoesService = {
  async list(tenantId?: string): Promise<Procuracao[]> {
    await delay();
    const all = readList<Procuracao>(KEY_PROCURACOES);
    return tenantId ? all.filter((p) => p.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Procuracao, "id" | "criadoEm">, autor = "Sistema"): Promise<Procuracao> {
    await delay();
    const novo: Procuracao = { ...payload, id: genId("proc"), criadoEm: new Date().toISOString() };
    const all = readList<Procuracao>(KEY_PROCURACOES);
    all.unshift(novo);
    writeList(KEY_PROCURACOES, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Procurações", registroAfetado: novo.titulo });
    return novo;
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<Procuracao>(KEY_PROCURACOES);
    const alvo = all.find((p) => p.id === id);
    writeList(KEY_PROCURACOES, all.filter((p) => p.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Procurações", registroAfetado: alvo.titulo });
  },
};

/* ─── Termos e Políticas (com histórico de versões) ──────────────────────── */

export const TIPOS_TERMO = [
  "Termos de Uso", "Política de Privacidade", "LGPD", "Política de Motoristas",
  "Política de Passageiros", "Política de Cancelamento", "Outros Regulamentos",
] as const;
export type TipoTermo = typeof TIPOS_TERMO[number];

export interface TermoPolitica {
  id: string;
  tenantId: string;
  tipo: TipoTermo;
  versao: string;
  data: string;
  responsavel: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  ativo: boolean;
  criadoEm: string;
}

const KEY_TERMOS = "techdriver-juridico-termos";

export const termosPoliticasService = {
  async list(tenantId?: string): Promise<TermoPolitica[]> {
    await delay();
    const all = readList<TermoPolitica>(KEY_TERMOS);
    return (tenantId ? all.filter((t) => t.tenantId === tenantId) : all).sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  /** Cada nova versão é um registro novo — nunca sobrescreve o histórico. Se marcada
   *  como ativa, desativa automaticamente as versões anteriores do mesmo tipo. */
  async create(payload: Omit<TermoPolitica, "id" | "criadoEm">, autor = "Sistema"): Promise<TermoPolitica> {
    await delay();
    const novo: TermoPolitica = { ...payload, id: genId("term"), criadoEm: new Date().toISOString() };
    let all = readList<TermoPolitica>(KEY_TERMOS);
    if (novo.ativo) all = all.map((t) => (t.tipo === novo.tipo && t.tenantId === novo.tenantId ? { ...t, ativo: false } : t));
    all.unshift(novo);
    writeList(KEY_TERMOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação", modulo: "Termos e Políticas", registroAfetado: `${novo.tipo} v${novo.versao}` });
    return novo;
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<TermoPolitica>(KEY_TERMOS);
    const alvo = all.find((t) => t.id === id);
    writeList(KEY_TERMOS, all.filter((t) => t.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão", modulo: "Termos e Políticas", registroAfetado: `${alvo.tipo} v${alvo.versao}` });
  },
};

/* ─── Configurações do módulo ────────────────────────────────────────────── */

export interface ConfiguracoesJuridico {
  alerta90Dias: boolean;
  alerta60Dias: boolean;
  alerta30Dias: boolean;
  alerta15Dias: boolean;
  alerta7Dias: boolean;
  uploadTamanhoMaximoMB: number;
  uploadTiposPermitidos: string;
  retencaoArquivosDias: number;
}

const DEFAULT_CONFIG_JUR: ConfiguracoesJuridico = {
  alerta90Dias: true, alerta60Dias: true, alerta30Dias: true, alerta15Dias: true, alerta7Dias: true,
  uploadTamanhoMaximoMB: 20,
  uploadTiposPermitidos: "PDF, DOCX, XLSX, ZIP, PNG, JPG",
  retencaoArquivosDias: 1825,
};

const KEY_CONFIG_JUR = "techdriver-juridico-configuracoes";

export const configuracoesJuridicoService = {
  async get(): Promise<ConfiguracoesJuridico> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG_JUR);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG_JUR, JSON.stringify(DEFAULT_CONFIG_JUR));
      return DEFAULT_CONFIG_JUR;
    }
    try {
      return { ...DEFAULT_CONFIG_JUR, ...JSON.parse(raw) } as ConfiguracoesJuridico;
    } catch {
      return DEFAULT_CONFIG_JUR;
    }
  },
  async update(payload: Partial<ConfiguracoesJuridico>): Promise<ConfiguracoesJuridico> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG_JUR, JSON.stringify(atualizado));
    return atualizado;
  },
};
