// Módulo Jurídico & Contratos: central de governança jurídica e compliance da
// rede — contratos, licenças, autorizações, procurações, termos e políticas.
// "Contratos" tem entidade própria (backend/src/contracts). As outras 6
// sub-telas (licenças, autorizações, assinaturas, documentos, procurações,
// termos) agora usam uma entidade genérica só delas (backend/src/juridico-documentos
// — GET/POST/PATCH/DELETE /juridico-documentos, campos específicos de cada
// tipo dentro de `metadata` jsonb); a auditoria dessas 6 já é gravada pelo
// backend (AuditLogsService), então os serviços abaixo não chamam mais
// `registrarAuditoria` local para elas (só `contratosService` ainda chama).
import api from "./api";

interface JuridicoDocumentoRow {
  id: string;
  tenantId: string;
  tipo: string;
  titulo: string;
  status: string | null;
  ativo: boolean;
  arquivoBase64: string | null;
  arquivoNome: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

async function listarJuridicoDocumentos(tipo: string, tenantId?: string): Promise<JuridicoDocumentoRow[]> {
  const { data } = await api.get("/juridico-documentos", { params: { tipo, tenantId } });
  return data.data ?? [];
}

async function criarJuridicoDocumento(payload: {
  tenantId: string; tipo: string; titulo: string; status?: string; ativo?: boolean;
  arquivoBase64?: string | null; arquivoNome?: string | null; metadata?: Record<string, unknown>;
}): Promise<JuridicoDocumentoRow> {
  const { data } = await api.post("/juridico-documentos", payload);
  return data.data;
}

async function atualizarJuridicoDocumento(id: string, payload: Partial<{
  titulo: string; status: string; ativo: boolean; arquivoBase64: string | null; arquivoNome: string | null; metadata: Record<string, unknown>;
}>): Promise<JuridicoDocumentoRow> {
  const { data } = await api.patch(`/juridico-documentos/${id}`, payload);
  return data.data;
}

async function removerJuridicoDocumento(id: string): Promise<void> {
  await api.delete(`/juridico-documentos/${id}`);
}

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

function licencaFromApi(row: JuridicoDocumentoRow): Licenca {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, nome: row.titulo, tipo: (m.tipo as string) ?? "",
    orgaoEmissor: (m.orgaoEmissor as string) ?? "", numeroDocumento: m.numeroDocumento as string | undefined,
    cidade: (m.cidade as string) ?? "", estado: (m.estado as string) ?? "",
    vinculacao: (m.vinculacao as "Matriz" | "Franquia") ?? "Matriz",
    dataEmissao: (m.dataEmissao as string) ?? "", dataValidade: (m.dataValidade as string) ?? "",
    arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, criadoEm: row.createdAt,
  };
}

export const licencasService = {
  async list(tenantId?: string): Promise<Licenca[]> {
    const rows = await listarJuridicoDocumentos("LICENCA", tenantId);
    return rows.map(licencaFromApi);
  },
  async create(payload: Omit<Licenca, "id" | "criadoEm">): Promise<Licenca> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "LICENCA", titulo: payload.nome,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: {
        tipo: payload.tipo, orgaoEmissor: payload.orgaoEmissor, numeroDocumento: payload.numeroDocumento,
        cidade: payload.cidade, estado: payload.estado, vinculacao: payload.vinculacao,
        dataEmissao: payload.dataEmissao, dataValidade: payload.dataValidade,
      },
    });
    return licencaFromApi(row);
  },
  async update(id: string, payload: Partial<Licenca>): Promise<Licenca | null> {
    const row = await atualizarJuridicoDocumento(id, {
      titulo: payload.nome, arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: {
        tipo: payload.tipo, orgaoEmissor: payload.orgaoEmissor, numeroDocumento: payload.numeroDocumento,
        cidade: payload.cidade, estado: payload.estado, vinculacao: payload.vinculacao,
        dataEmissao: payload.dataEmissao, dataValidade: payload.dataValidade,
      },
    });
    return licencaFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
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

function autorizacaoFromApi(row: JuridicoDocumentoRow): Autorizacao {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, nome: row.titulo,
    numero: m.numero as string | undefined, orgaoEmissor: (m.orgaoEmissor as string) ?? "",
    validade: (m.validade as string) ?? "", arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, criadoEm: row.createdAt,
  };
}

export const autorizacoesService = {
  async list(tenantId?: string): Promise<Autorizacao[]> {
    const rows = await listarJuridicoDocumentos("AUTORIZACAO", tenantId);
    return rows.map(autorizacaoFromApi);
  },
  async create(payload: Omit<Autorizacao, "id" | "criadoEm">): Promise<Autorizacao> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "AUTORIZACAO", titulo: payload.nome,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { numero: payload.numero, orgaoEmissor: payload.orgaoEmissor, validade: payload.validade },
    });
    return autorizacaoFromApi(row);
  },
  async update(id: string, payload: Partial<Autorizacao>): Promise<Autorizacao | null> {
    const row = await atualizarJuridicoDocumento(id, {
      titulo: payload.nome, arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { numero: payload.numero, orgaoEmissor: payload.orgaoEmissor, validade: payload.validade },
    });
    return autorizacaoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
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

function assinaturaFromApi(row: JuridicoDocumentoRow): Assinatura {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, documentoNome: row.titulo,
    assinanteNome: (m.assinanteNome as string) ?? "", assinanteEmail: (m.assinanteEmail as string) ?? "",
    dataEnvio: (m.dataEnvio as string) ?? "", validade: m.validade as string | undefined,
    status: (row.status as StatusAssinatura) ?? "AGUARDANDO", criadoEm: row.createdAt,
  };
}

export const assinaturasService = {
  async list(tenantId?: string): Promise<Assinatura[]> {
    const rows = await listarJuridicoDocumentos("ASSINATURA", tenantId);
    return rows.map(assinaturaFromApi);
  },
  async create(payload: Omit<Assinatura, "id" | "criadoEm">): Promise<Assinatura> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "ASSINATURA", titulo: payload.documentoNome, status: payload.status,
      metadata: { assinanteNome: payload.assinanteNome, assinanteEmail: payload.assinanteEmail, dataEnvio: payload.dataEnvio, validade: payload.validade },
    });
    return assinaturaFromApi(row);
  },
  async updateStatus(id: string, status: StatusAssinatura): Promise<Assinatura | null> {
    const row = await atualizarJuridicoDocumento(id, { status });
    return assinaturaFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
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

function documentoJuridicoFromApi(row: JuridicoDocumentoRow): DocumentoJuridico {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, titulo: row.titulo, categoria: (m.categoria as string) ?? "Outros",
    arquivo: row.arquivoBase64 ?? "", arquivoNome: row.arquivoNome ?? "", data: (m.data as string) ?? "",
    responsavel: m.responsavel as string | undefined, observacoes: m.observacoes as string | undefined, criadoEm: row.createdAt,
  };
}

export const documentosJuridicosService = {
  async list(tenantId?: string): Promise<DocumentoJuridico[]> {
    const rows = await listarJuridicoDocumentos("DOCUMENTO", tenantId);
    return rows.map(documentoJuridicoFromApi).sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<DocumentoJuridico, "id" | "criadoEm">): Promise<DocumentoJuridico> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "DOCUMENTO", titulo: payload.titulo,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { categoria: payload.categoria, data: payload.data, responsavel: payload.responsavel, observacoes: payload.observacoes },
    });
    return documentoJuridicoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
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

function procuracaoFromApi(row: JuridicoDocumentoRow): Procuracao {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, titulo: row.titulo,
    outorgante: (m.outorgante as string) ?? "", outorgado: (m.outorgado as string) ?? "",
    dataInicial: (m.dataInicial as string) ?? "", dataFinal: (m.dataFinal as string) ?? "",
    arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, criadoEm: row.createdAt,
  };
}

export const procuracoesService = {
  async list(tenantId?: string): Promise<Procuracao[]> {
    const rows = await listarJuridicoDocumentos("PROCURACAO", tenantId);
    return rows.map(procuracaoFromApi);
  },
  async create(payload: Omit<Procuracao, "id" | "criadoEm">): Promise<Procuracao> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "PROCURACAO", titulo: payload.titulo,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { outorgante: payload.outorgante, outorgado: payload.outorgado, dataInicial: payload.dataInicial, dataFinal: payload.dataFinal },
    });
    return procuracaoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Termos e Políticas (com histórico de versões) ──────────────────────── */

// "Política de Segurança" entrou junto com a tela "Sobre o TechDriver" do app
// do motorista, que lista exatamente Termos de Uso / Privacidade / Segurança /
// LGPD — os quatro precisam existir aqui para serem publicáveis.
export const TIPOS_TERMO = [
  "Termos de Uso", "Política de Privacidade", "Política de Segurança", "LGPD",
  "Política de Motoristas", "Política de Passageiros", "Política de Cancelamento",
  "Outros Regulamentos",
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
  /** Texto integral. É o que o app do motorista consegue renderizar na tela de
   *  leitura — um PDF em base64 (`arquivo`) serve para o acervo jurídico, mas
   *  não é exibível dentro do aplicativo. */
  conteudo?: string | null;
  ativo: boolean;
  criadoEm: string;
}

function termoFromApi(row: JuridicoDocumentoRow): TermoPolitica {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, tipo: (m.tipoTermo as TipoTermo) ?? "Outros Regulamentos",
    versao: (m.versao as string) ?? "", data: (m.data as string) ?? "", responsavel: (m.responsavel as string) ?? "",
    arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, conteudo: (m.conteudo as string) ?? null,
    ativo: row.ativo, criadoEm: row.createdAt,
  };
}

export const termosPoliticasService = {
  async list(tenantId?: string): Promise<TermoPolitica[]> {
    const rows = await listarJuridicoDocumentos("TERMO", tenantId);
    return rows.map(termoFromApi).sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  /** Cada nova versão é um registro novo — nunca sobrescreve o histórico. Se marcada
   *  como ativa, o backend desativa automaticamente as versões anteriores do mesmo tipo. */
  async create(payload: Omit<TermoPolitica, "id" | "criadoEm">): Promise<TermoPolitica> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "TERMO", titulo: payload.tipo, ativo: payload.ativo,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: {
        tipoTermo: payload.tipo, versao: payload.versao, data: payload.data,
        responsavel: payload.responsavel, conteudo: payload.conteudo ?? null,
      },
    });
    return termoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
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
