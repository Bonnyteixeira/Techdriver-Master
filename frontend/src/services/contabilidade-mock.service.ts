// Módulo Contabilidade: central digital para escritórios de contabilidade
// realizarem a contabilidade da Matriz e das Franquias direto pela
// plataforma. Não existe conceito de contabilidade nem de escritório
// contábil no backend — tudo aqui é local/localStorage, mesmo padrão já
// usado em Recursos Humanos, Central de Atendimento, Financeiro e Pagamentos.
//
// A árvore de permissões e os tipos de PermissoesState são reaproveitados
// diretamente do módulo Recursos Humanos (mesmo precedente do MiniBarChart,
// compartilhado entre Financeiro e Central de Atendimento) — é a mesma
// estrutura de módulos do sistema, não faz sentido duplicar.
import { PermissoesState, permissoesVazias } from "./recursos-humanos-mock.service";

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

/* ─── Auditoria (log global do módulo) ───────────────────────────────────── */

export interface LogAuditoriaContabil {
  id: string;
  tenantId: string;
  dataHora: string;
  autor: string;
  escritorio: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
}

const KEY_AUDITORIA = "techdriver-contab-auditoria";

function registrarAuditoria(entry: Omit<LogAuditoriaContabil, "id" | "dataHora">): void {
  const novo: LogAuditoriaContabil = { ...entry, id: genId("audit"), dataHora: new Date().toISOString() };
  const all = readList<LogAuditoriaContabil>(KEY_AUDITORIA);
  all.unshift(novo);
  writeList(KEY_AUDITORIA, all.slice(0, 500));
}

export function registrarEmissaoRelatorio(tenantId: string, autor: string, tipoRelatorio: string): void {
  registrarAuditoria({ tenantId, autor, escritorio: "", acao: `Emitiu o relatório "${tipoRelatorio}"`, modulo: "Relatórios", registroAfetado: tipoRelatorio });
}

export const auditoriaContabilService = {
  async list(tenantId?: string): Promise<LogAuditoriaContabil[]> {
    await delay();
    const all = readList<LogAuditoriaContabil>(KEY_AUDITORIA);
    return (tenantId ? all.filter((a) => a.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
};

/* ─── Escritórios Contábeis ──────────────────────────────────────────────── */

export type StatusEscritorio = "ATIVO" | "INATIVO";
export type StatusAcessoContabil = "CONVITE_ENVIADO" | "AGUARDANDO_PRIMEIRO_ACESSO" | "ATIVO" | "BLOQUEADO" | "INATIVO";

export interface EscritorioContabil {
  id: string;
  tenantId: string;
  /** Franquias atendidas por este escritório (tenantIds); vazio = toda a rede */
  franquiasVinculadas: string[];

  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual?: string;
  inscricaoMunicipal?: string;
  dataFundacao?: string | null;

  telefoneComercial: string;
  whatsapp: string;
  emailPrincipal: string;

  cep?: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;

  responsavelNome: string;
  responsavelCpf: string;
  responsavelCrc: string;
  responsavelTelefone: string;
  responsavelWhatsapp: string;
  responsavelEmail: string;

  possuiAcesso: boolean;
  emailAcesso?: string;
  login?: string;
  perfilAcesso?: string | null;
  statusAcesso: StatusAcessoContabil;
  ultimoAcesso?: string | null;
  senhaTemporaria?: string | null;

  permissoes: PermissoesState;
  status: StatusEscritorio;
  criadoEm: string;
}

const KEY_ESCRITORIOS = "techdriver-contab-escritorios";

function gerarSenhaTemporaria(): string {
  return `Td${Math.random().toString(36).slice(2, 6)}${Math.floor(Math.random() * 90 + 10)}!`;
}

export const escritoriosContabeisService = {
  async list(tenantId?: string): Promise<EscritorioContabil[]> {
    await delay();
    const all = readList<EscritorioContabil>(KEY_ESCRITORIOS);
    return tenantId ? all.filter((e) => e.tenantId === tenantId || e.franquiasVinculadas.includes(tenantId)) : all;
  },
  async get(id: string): Promise<EscritorioContabil | null> {
    await delay();
    return readList<EscritorioContabil>(KEY_ESCRITORIOS).find((e) => e.id === id) ?? null;
  },
  async create(payload: Omit<EscritorioContabil, "id" | "criadoEm" | "statusAcesso" | "senhaTemporaria">, autor = "Sistema"): Promise<EscritorioContabil> {
    await delay();
    const senhaTemporaria = payload.possuiAcesso ? gerarSenhaTemporaria() : null;
    const novo: EscritorioContabil = {
      ...payload,
      id: genId("escr"),
      criadoEm: new Date().toISOString(),
      statusAcesso: payload.possuiAcesso ? "CONVITE_ENVIADO" : "INATIVO",
      senhaTemporaria,
    };
    const all = readList<EscritorioContabil>(KEY_ESCRITORIOS);
    all.unshift(novo);
    writeList(KEY_ESCRITORIOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, escritorio: novo.nomeFantasia, acao: `Cadastrou o escritório contábil "${novo.nomeFantasia}"`, modulo: "Escritórios Contábeis", registroAfetado: novo.nomeFantasia });
    return novo;
  },
  async update(id: string, payload: Partial<EscritorioContabil>, autor = "Sistema"): Promise<EscritorioContabil | null> {
    await delay();
    const all = readList<EscritorioContabil>(KEY_ESCRITORIOS);
    const idx = all.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_ESCRITORIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, escritorio: all[idx].nomeFantasia, acao: `Atualizou o escritório "${all[idx].nomeFantasia}"`, modulo: "Escritórios Contábeis", registroAfetado: all[idx].nomeFantasia });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<EscritorioContabil>(KEY_ESCRITORIOS);
    const alvo = all.find((e) => e.id === id);
    writeList(KEY_ESCRITORIOS, all.filter((e) => e.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, escritorio: alvo.nomeFantasia, acao: `Excluiu o escritório "${alvo.nomeFantasia}"`, modulo: "Escritórios Contábeis", registroAfetado: alvo.nomeFantasia });
  },
  async ativar(id: string, autor = "Sistema"): Promise<EscritorioContabil | null> {
    await delay();
    const all = readList<EscritorioContabil>(KEY_ESCRITORIOS);
    const idx = all.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: "ATIVO" };
    writeList(KEY_ESCRITORIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, escritorio: all[idx].nomeFantasia, acao: `Ativou o escritório "${all[idx].nomeFantasia}"`, modulo: "Escritórios Contábeis", registroAfetado: all[idx].nomeFantasia });
    return all[idx];
  },
  async desativar(id: string, autor = "Sistema"): Promise<EscritorioContabil | null> {
    await delay();
    const all = readList<EscritorioContabil>(KEY_ESCRITORIOS);
    const idx = all.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: "INATIVO" };
    writeList(KEY_ESCRITORIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, escritorio: all[idx].nomeFantasia, acao: `Desativou o escritório "${all[idx].nomeFantasia}"`, modulo: "Escritórios Contábeis", registroAfetado: all[idx].nomeFantasia });
    return all[idx];
  },
};

/* ─── Usuários Contábeis (equipe de um escritório) ───────────────────────── */

export type StatusUsuarioContabil = "ATIVO" | "INATIVO";

export interface UsuarioContabil {
  id: string;
  tenantId: string;
  escritorioId: string;
  nome: string;
  cargo: string;
  email: string;
  telefone: string;
  status: StatusUsuarioContabil;
  ultimoAcesso?: string | null;
  criadoEm: string;
}

const KEY_USUARIOS = "techdriver-contab-usuarios";

export const usuariosContabeisService = {
  async list(tenantId?: string): Promise<UsuarioContabil[]> {
    await delay();
    const all = readList<UsuarioContabil>(KEY_USUARIOS);
    return tenantId ? all.filter((u) => u.tenantId === tenantId) : all;
  },
  async create(payload: Omit<UsuarioContabil, "id" | "criadoEm">, autor = "Sistema", escritorioNome = ""): Promise<UsuarioContabil> {
    await delay();
    const novo: UsuarioContabil = { ...payload, id: genId("usercontab"), criadoEm: new Date().toISOString() };
    const all = readList<UsuarioContabil>(KEY_USUARIOS);
    all.unshift(novo);
    writeList(KEY_USUARIOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, escritorio: escritorioNome, acao: `Cadastrou o usuário contábil "${novo.nome}"`, modulo: "Usuários Contábeis", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<UsuarioContabil>, autor = "Sistema", escritorioNome = ""): Promise<UsuarioContabil | null> {
    await delay();
    const all = readList<UsuarioContabil>(KEY_USUARIOS);
    const idx = all.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_USUARIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, escritorio: escritorioNome, acao: `Atualizou o usuário contábil "${all[idx].nome}"`, modulo: "Usuários Contábeis", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema", escritorioNome = ""): Promise<void> {
    await delay();
    const all = readList<UsuarioContabil>(KEY_USUARIOS);
    const alvo = all.find((u) => u.id === id);
    writeList(KEY_USUARIOS, all.filter((u) => u.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, escritorio: escritorioNome, acao: `Excluiu o usuário contábil "${alvo.nome}"`, modulo: "Usuários Contábeis", registroAfetado: alvo.nome });
  },
};

/* ─── Documentos Contábeis ───────────────────────────────────────────────── */

export const CATEGORIAS_DOCUMENTO = ["Notas Fiscais", "Folha de Pagamento", "Guias", "Contratos", "Impostos", "Certidões", "Balancetes", "Outros"] as const;
/** Texto livre — o usuário pode criar categorias novas além das sugeridas acima. */
export type CategoriaDocumento = string;
export type StatusDocumento = "PENDENTE" | "ENVIADO" | "PROCESSADO";
export const EXTENSOES_PERMITIDAS = [".pdf", ".xml", ".xlsx", ".csv", ".docx", ".zip"];

export interface DocumentoContabil {
  id: string;
  tenantId: string;
  nome: string;
  categoria: CategoriaDocumento;
  arquivo: string;
  tipoArquivo: string;
  tamanhoBytes: number;
  autor: string;
  franquiaNome: string;
  status: StatusDocumento;
  criadoEm: string;
}

const KEY_DOCUMENTOS = "techdriver-contab-documentos";

export const documentosContabeisService = {
  async list(tenantId?: string): Promise<DocumentoContabil[]> {
    await delay();
    const all = readList<DocumentoContabil>(KEY_DOCUMENTOS);
    return (tenantId ? all.filter((d) => d.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async upload(payload: Omit<DocumentoContabil, "id" | "criadoEm" | "status">, autor = "Sistema"): Promise<DocumentoContabil> {
    await delay();
    const novo: DocumentoContabil = { ...payload, id: genId("doc"), criadoEm: new Date().toISOString(), status: "ENVIADO" };
    const all = readList<DocumentoContabil>(KEY_DOCUMENTOS);
    all.unshift(novo);
    writeList(KEY_DOCUMENTOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, escritorio: "", acao: `Enviou o documento "${novo.nome}"`, modulo: "Documentos Contábeis", registroAfetado: novo.nome });
    return novo;
  },
  async updateStatus(id: string, status: StatusDocumento, autor = "Sistema"): Promise<DocumentoContabil | null> {
    await delay();
    const all = readList<DocumentoContabil>(KEY_DOCUMENTOS);
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_DOCUMENTOS, all);
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<DocumentoContabil>(KEY_DOCUMENTOS);
    const alvo = all.find((d) => d.id === id);
    writeList(KEY_DOCUMENTOS, all.filter((d) => d.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, escritorio: "", acao: `Excluiu o documento "${alvo.nome}"`, modulo: "Documentos Contábeis", registroAfetado: alvo.nome });
  },
};

/* ─── Obrigações Fiscais ─────────────────────────────────────────────────── */

export const NOMES_OBRIGACAO = ["DAS", "FGTS", "INSS", "Pró-Labore", "Simples Nacional", "Outra"] as const;
export type StatusObrigacao = "PENDENTE" | "PAGA" | "ATRASADA";

export interface ObrigacaoFiscal {
  id: string;
  tenantId: string;
  nome: string;
  competencia: string;
  vencimento: string;
  status: StatusObrigacao;
  responsavel: string;
  criadoEm: string;
}

const KEY_OBRIGACOES = "techdriver-contab-obrigacoes";

export const obrigacoesFiscaisService = {
  async list(tenantId?: string): Promise<ObrigacaoFiscal[]> {
    await delay();
    const all = readList<ObrigacaoFiscal>(KEY_OBRIGACOES);
    return tenantId ? all.filter((o) => o.tenantId === tenantId) : all;
  },
  async create(payload: Omit<ObrigacaoFiscal, "id" | "criadoEm">, autor = "Sistema"): Promise<ObrigacaoFiscal> {
    await delay();
    const novo: ObrigacaoFiscal = { ...payload, id: genId("obrig"), criadoEm: new Date().toISOString() };
    const all = readList<ObrigacaoFiscal>(KEY_OBRIGACOES);
    all.unshift(novo);
    writeList(KEY_OBRIGACOES, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, escritorio: "", acao: `Cadastrou a obrigação "${novo.nome}" (${novo.competencia})`, modulo: "Obrigações Fiscais", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<ObrigacaoFiscal>, autor = "Sistema"): Promise<ObrigacaoFiscal | null> {
    await delay();
    const all = readList<ObrigacaoFiscal>(KEY_OBRIGACOES);
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_OBRIGACOES, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, escritorio: "", acao: `Atualizou a obrigação "${all[idx].nome}" (${all[idx].competencia})`, modulo: "Obrigações Fiscais", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor = "Sistema"): Promise<void> {
    await delay();
    const all = readList<ObrigacaoFiscal>(KEY_OBRIGACOES);
    const alvo = all.find((o) => o.id === id);
    writeList(KEY_OBRIGACOES, all.filter((o) => o.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, escritorio: "", acao: `Excluiu a obrigação "${alvo.nome}"`, modulo: "Obrigações Fiscais", registroAfetado: alvo.nome });
  },
};

/* ─── Configurações do módulo ────────────────────────────────────────────── */

export interface ConfiguracoesContabilidade {
  forcarTrocaSenhaPrimeiroAcesso: boolean;
  autenticacaoDoisFatores: boolean;
  tempoSessaoMinutos: number;
  enviarCredenciaisPorEmail: boolean;
  alertasObrigacoes: boolean;
  documentosPendentesNotif: boolean;
  integracaoReceitaFederal: boolean;
  integracaoESocial: boolean;
  integracaoSefaz: boolean;
  integracaoPrefeituras: boolean;
}

const DEFAULT_CONFIG_CONTAB: ConfiguracoesContabilidade = {
  forcarTrocaSenhaPrimeiroAcesso: true,
  autenticacaoDoisFatores: false,
  tempoSessaoMinutos: 60,
  enviarCredenciaisPorEmail: true,
  alertasObrigacoes: true,
  documentosPendentesNotif: true,
  integracaoReceitaFederal: false,
  integracaoESocial: false,
  integracaoSefaz: false,
  integracaoPrefeituras: false,
};

const KEY_CONFIG_CONTAB = "techdriver-contab-configuracoes";

export const configuracoesContabilidadeService = {
  async get(): Promise<ConfiguracoesContabilidade> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG_CONTAB);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG_CONTAB, JSON.stringify(DEFAULT_CONFIG_CONTAB));
      return DEFAULT_CONFIG_CONTAB;
    }
    try {
      return { ...DEFAULT_CONFIG_CONTAB, ...JSON.parse(raw) } as ConfiguracoesContabilidade;
    } catch {
      return DEFAULT_CONFIG_CONTAB;
    }
  },
  async update(payload: Partial<ConfiguracoesContabilidade>): Promise<ConfiguracoesContabilidade> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG_CONTAB, JSON.stringify(atualizado));
    return atualizado;
  },
};

export { permissoesVazias };
export type { PermissoesState };
