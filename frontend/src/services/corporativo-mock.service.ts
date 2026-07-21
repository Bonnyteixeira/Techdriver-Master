// Dados do módulo Corporativo (mobilidade empresarial). Não existe nenhum
// backend real para empresas conveniadas / contratos corporativos / centros
// de custo — tudo aqui é local/localStorage, mesmo padrão dos módulos
// Segurança, Marketing & Promoções, Central de Suporte e das partes mock do
// Marketplace (genId/readList/writeList/delay/registrarAuditoria).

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

export interface LogAuditoriaCorporativo {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const KEY_AUDITORIA = "techdriver-corporativo-auditoria";

export function registrarAuditoriaCorporativo(entry: Omit<LogAuditoriaCorporativo, "id" | "dataHora">): void {
  const all = readList<LogAuditoriaCorporativo>(KEY_AUDITORIA);
  all.unshift({ ...entry, id: genId("audcorp"), dataHora: new Date().toISOString() });
  writeList(KEY_AUDITORIA, all);
}

export const auditoriaCorporativoService = {
  async list(tenantId?: string): Promise<LogAuditoriaCorporativo[]> {
    await delay();
    const all = readList<LogAuditoriaCorporativo>(KEY_AUDITORIA);
    return (tenantId ? all.filter((l) => l.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
};

/* ─── Empresas ───────────────────────────────────────────────────────────── */

export type StatusEmpresa = "ATIVA" | "INATIVA";
export type FormaPagamentoEmpresa = "BOLETO" | "PIX" | "CARTAO_CREDITO" | "TRANSFERENCIA";

export interface Empresa {
  id: string;
  tenantId: string;
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual: string;
  inscricaoMunicipal: string;
  responsavel: string;
  cargo: string;
  ddd: string;
  telefone: string;
  whatsapp: string;
  email: string;
  cep: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
  limiteCredito: number;
  formaPagamento: FormaPagamentoEmpresa;
  diaFechamento: number;
  diaVencimento: number;
  status: StatusEmpresa;
  portalAtivo: boolean;
  portalEmail: string;
  createdAt: string;
  updatedAt: string;
}

const KEY_EMPRESAS = "techdriver-corporativo-empresas";

export const empresasService = {
  async list(tenantId?: string): Promise<Empresa[]> {
    await delay();
    const all = readList<Empresa>(KEY_EMPRESAS);
    return (tenantId ? all.filter((e) => e.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Empresa, "id" | "createdAt" | "updatedAt">, autor: string): Promise<Empresa> {
    await delay();
    const agora = new Date().toISOString();
    const nova: Empresa = { ...payload, id: genId("emp"), createdAt: agora, updatedAt: agora };
    const all = readList<Empresa>(KEY_EMPRESAS);
    all.unshift(nova);
    writeList(KEY_EMPRESAS, all);
    registrarAuditoriaCorporativo({ tenantId: nova.tenantId, autor, acao: "Criação de Empresa", modulo: "Empresas", registroAfetado: nova.nomeFantasia });
    return nova;
  },
  async update(id: string, payload: Partial<Empresa>, autor: string): Promise<Empresa | null> {
    await delay();
    const all = readList<Empresa>(KEY_EMPRESAS);
    const idx = all.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload, updatedAt: new Date().toISOString() };
    writeList(KEY_EMPRESAS, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Empresa", modulo: "Empresas", registroAfetado: all[idx].nomeFantasia });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Empresa>(KEY_EMPRESAS);
    const alvo = all.find((e) => e.id === id);
    writeList(KEY_EMPRESAS, all.filter((e) => e.id !== id));
    if (alvo) registrarAuditoriaCorporativo({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Empresa", modulo: "Empresas", registroAfetado: alvo.nomeFantasia });
  },
};

/* ─── Contratos ──────────────────────────────────────────────────────────── */

export type StatusContrato = "ATIVO" | "SUSPENSO" | "ENCERRADO" | "VENCIDO";

export const STATUS_CONTRATO: { value: StatusContrato; label: string }[] = [
  { value: "ATIVO", label: "Ativo" }, { value: "SUSPENSO", label: "Suspenso" }, { value: "ENCERRADO", label: "Encerrado" }, { value: "VENCIDO", label: "Vencido" },
];

export interface Contrato {
  id: string;
  tenantId: string;
  empresaId: string;
  empresaNome: string;
  numero: string;
  dataInicial: string;
  dataFinal: string;
  valorContratado: number;
  observacoes: string;
  arquivos: string[];
  status: StatusContrato;
  createdAt: string;
}

const KEY_CONTRATOS = "techdriver-corporativo-contratos";

export const contratosService = {
  async list(tenantId?: string): Promise<Contrato[]> {
    await delay();
    const all = readList<Contrato>(KEY_CONTRATOS);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Contrato, "id" | "createdAt">, autor: string): Promise<Contrato> {
    await delay();
    const novo: Contrato = { ...payload, id: genId("ctr"), createdAt: new Date().toISOString() };
    const all = readList<Contrato>(KEY_CONTRATOS);
    all.unshift(novo);
    writeList(KEY_CONTRATOS, all);
    registrarAuditoriaCorporativo({ tenantId: novo.tenantId, autor, acao: "Criação de Contrato", modulo: "Contratos", registroAfetado: novo.numero });
    return novo;
  },
  async update(id: string, payload: Partial<Contrato>, autor: string): Promise<Contrato | null> {
    await delay();
    const all = readList<Contrato>(KEY_CONTRATOS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CONTRATOS, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Contrato", modulo: "Contratos", registroAfetado: all[idx].numero });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Contrato>(KEY_CONTRATOS);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_CONTRATOS, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoriaCorporativo({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Contrato", modulo: "Contratos", registroAfetado: alvo.numero });
  },
};

/* ─── Centros de Custo ───────────────────────────────────────────────────── */

export type StatusItem = "ATIVO" | "INATIVO";

export interface CentroCusto {
  id: string;
  tenantId: string;
  empresaId: string;
  empresaNome: string;
  codigo: string;
  nome: string;
  descricao: string;
  gestor: string;
  status: StatusItem;
  createdAt: string;
}

const KEY_CENTROS_CUSTO = "techdriver-corporativo-centros-custo";

export const centrosCustoService = {
  async list(tenantId?: string): Promise<CentroCusto[]> {
    await delay();
    const all = readList<CentroCusto>(KEY_CENTROS_CUSTO);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<CentroCusto, "id" | "createdAt">, autor: string): Promise<CentroCusto> {
    await delay();
    const novo: CentroCusto = { ...payload, id: genId("cc"), createdAt: new Date().toISOString() };
    const all = readList<CentroCusto>(KEY_CENTROS_CUSTO);
    all.unshift(novo);
    writeList(KEY_CENTROS_CUSTO, all);
    registrarAuditoriaCorporativo({ tenantId: novo.tenantId, autor, acao: "Criação de Centro de Custo", modulo: "Centros de Custo", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<CentroCusto>, autor: string): Promise<CentroCusto | null> {
    await delay();
    const all = readList<CentroCusto>(KEY_CENTROS_CUSTO);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CENTROS_CUSTO, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Centro de Custo", modulo: "Centros de Custo", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<CentroCusto>(KEY_CENTROS_CUSTO);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_CENTROS_CUSTO, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoriaCorporativo({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Centro de Custo", modulo: "Centros de Custo", registroAfetado: alvo.nome });
  },
};

/* ─── Funcionários Corporativos ──────────────────────────────────────────── */

export interface FuncionarioCorporativo {
  id: string;
  tenantId: string;
  empresaId: string;
  empresaNome: string;
  nome: string;
  cpf: string;
  email: string;
  telefone: string;
  centroCustoId: string;
  centroCustoNome: string;
  cargo: string;
  departamento: string;
  limiteValorDiario: number;
  limiteValorMensal: number;
  limiteQtdCorridas: number;
  horarioInicio: string;
  horarioFim: string;
  status: StatusItem;
  createdAt: string;
}

const KEY_FUNCIONARIOS = "techdriver-corporativo-funcionarios";

export const funcionariosCorporativosService = {
  async list(tenantId?: string): Promise<FuncionarioCorporativo[]> {
    await delay();
    const all = readList<FuncionarioCorporativo>(KEY_FUNCIONARIOS);
    return tenantId ? all.filter((f) => f.tenantId === tenantId) : all;
  },
  async create(payload: Omit<FuncionarioCorporativo, "id" | "createdAt">, autor: string): Promise<FuncionarioCorporativo> {
    await delay();
    const novo: FuncionarioCorporativo = { ...payload, id: genId("func"), createdAt: new Date().toISOString() };
    const all = readList<FuncionarioCorporativo>(KEY_FUNCIONARIOS);
    all.unshift(novo);
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoriaCorporativo({ tenantId: novo.tenantId, autor, acao: "Criação de Funcionário", modulo: "Funcionários", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<FuncionarioCorporativo>, autor: string): Promise<FuncionarioCorporativo | null> {
    await delay();
    const all = readList<FuncionarioCorporativo>(KEY_FUNCIONARIOS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_FUNCIONARIOS, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: "Alteração de limites/dados do Funcionário", modulo: "Funcionários", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<FuncionarioCorporativo>(KEY_FUNCIONARIOS);
    const alvo = all.find((f) => f.id === id);
    writeList(KEY_FUNCIONARIOS, all.filter((f) => f.id !== id));
    if (alvo) registrarAuditoriaCorporativo({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Funcionário", modulo: "Funcionários", registroAfetado: alvo.nome });
  },
};

/* ─── Regras de Utilização ───────────────────────────────────────────────── */

export interface PermissoesUtilizacao {
  urbanas: boolean;
  intermunicipais: boolean;
  aeroporto: boolean;
  executivo: boolean;
  black: boolean;
  personalizados: boolean;
}

export const PERMISSOES_PADRAO: PermissoesUtilizacao = {
  urbanas: true, intermunicipais: false, aeroporto: true, executivo: false, black: false, personalizados: false,
};

export interface RestricoesUtilizacao {
  horarioInicio: string;
  horarioFim: string;
  diasSemana: number[]; // 0=domingo .. 6=sábado
  limiteFinanceiroMensal: number;
}

export const RESTRICOES_PADRAO: RestricoesUtilizacao = {
  horarioInicio: "06:00", horarioFim: "22:00", diasSemana: [1, 2, 3, 4, 5], limiteFinanceiroMensal: 5000,
};

export interface RegraUtilizacao {
  empresaId: string;
  tenantId: string;
  permissoes: PermissoesUtilizacao;
  restricoes: RestricoesUtilizacao;
}

const KEY_REGRAS = "techdriver-corporativo-regras-utilizacao";

export const regrasUtilizacaoService = {
  async get(empresaId: string, tenantId: string): Promise<RegraUtilizacao> {
    await delay();
    const all = readList<RegraUtilizacao>(KEY_REGRAS);
    return all.find((r) => r.empresaId === empresaId) ?? { empresaId, tenantId, permissoes: { ...PERMISSOES_PADRAO }, restricoes: { ...RESTRICOES_PADRAO } };
  },
  async update(regra: RegraUtilizacao, autor: string): Promise<RegraUtilizacao> {
    await delay();
    const all = readList<RegraUtilizacao>(KEY_REGRAS);
    const idx = all.findIndex((r) => r.empresaId === regra.empresaId);
    if (idx === -1) all.push(regra); else all[idx] = regra;
    writeList(KEY_REGRAS, all);
    registrarAuditoriaCorporativo({ tenantId: regra.tenantId, autor, acao: "Atualização de Regras de Utilização", modulo: "Regras de Utilização", registroAfetado: regra.empresaId });
    return regra;
  },
};

/* ─── Solicitações ───────────────────────────────────────────────────────── */

export type TipoSolicitacao = "INDIVIDUAL" | "TERCEIROS" | "AGENDAMENTO" | "RECORRENTE";
export type StatusSolicitacao = "PENDENTE" | "APROVADA" | "REJEITADA" | "CONVERTIDA";

export const TIPOS_SOLICITACAO: { value: TipoSolicitacao; label: string }[] = [
  { value: "INDIVIDUAL", label: "Solicitação Individual" }, { value: "TERCEIROS", label: "Solicitação para Terceiros" },
  { value: "AGENDAMENTO", label: "Agendamento" }, { value: "RECORRENTE", label: "Corrida Recorrente" },
];

export interface Solicitacao {
  id: string;
  tenantId: string;
  empresaId: string;
  empresaNome: string;
  funcionarioId: string;
  funcionarioNome: string;
  tipo: TipoSolicitacao;
  origem: string;
  destino: string;
  dataHora: string;
  paraTerceiroNome: string;
  diasRecorrencia: number[];
  status: StatusSolicitacao;
  createdAt: string;
}

const KEY_SOLICITACOES = "techdriver-corporativo-solicitacoes";

export const solicitacoesService = {
  async list(tenantId?: string): Promise<Solicitacao[]> {
    await delay();
    const all = readList<Solicitacao>(KEY_SOLICITACOES);
    return (tenantId ? all.filter((s) => s.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Solicitacao, "id" | "createdAt" | "status">, autor: string): Promise<Solicitacao> {
    await delay();
    const nova: Solicitacao = { ...payload, id: genId("sol"), status: "PENDENTE", createdAt: new Date().toISOString() };
    const all = readList<Solicitacao>(KEY_SOLICITACOES);
    all.unshift(nova);
    writeList(KEY_SOLICITACOES, all);
    registrarAuditoriaCorporativo({ tenantId: nova.tenantId, autor, acao: "Criação de Solicitação", modulo: "Solicitações", registroAfetado: `${nova.origem} → ${nova.destino}` });
    return nova;
  },
  async updateStatus(id: string, status: StatusSolicitacao, autor: string): Promise<Solicitacao | null> {
    await delay();
    const all = readList<Solicitacao>(KEY_SOLICITACOES);
    const idx = all.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_SOLICITACOES, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: `Solicitação marcada como ${status}`, modulo: "Solicitações", registroAfetado: `${all[idx].origem} → ${all[idx].destino}` });
    return all[idx];
  },
};

/* ─── Corridas Corporativas ──────────────────────────────────────────────── */

export type StatusCorridaCorporativa = "SOLICITADA" | "EM_ANDAMENTO" | "CONCLUIDA" | "CANCELADA";

export interface CorridaCorporativa {
  id: string;
  tenantId: string;
  empresaId: string;
  empresaNome: string;
  funcionarioId: string;
  funcionarioNome: string;
  data: string;
  origem: string;
  destino: string;
  categoria: string;
  valor: number;
  centroCustoId: string;
  centroCustoNome: string;
  status: StatusCorridaCorporativa;
  createdAt: string;
}

const KEY_CORRIDAS = "techdriver-corporativo-corridas";

export const corridasCorporativasService = {
  async list(tenantId?: string): Promise<CorridaCorporativa[]> {
    await delay();
    const all = readList<CorridaCorporativa>(KEY_CORRIDAS);
    return (tenantId ? all.filter((c) => c.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<CorridaCorporativa, "id" | "createdAt">, autor: string): Promise<CorridaCorporativa> {
    await delay();
    const nova: CorridaCorporativa = { ...payload, id: genId("ccorp"), createdAt: new Date().toISOString() };
    const all = readList<CorridaCorporativa>(KEY_CORRIDAS);
    all.unshift(nova);
    writeList(KEY_CORRIDAS, all);
    registrarAuditoriaCorporativo({ tenantId: nova.tenantId, autor, acao: "Registro de Corrida Corporativa", modulo: "Corridas Corporativas", registroAfetado: `${nova.origem} → ${nova.destino}` });
    return nova;
  },
  async updateStatus(id: string, status: StatusCorridaCorporativa, autor: string): Promise<CorridaCorporativa | null> {
    await delay();
    const all = readList<CorridaCorporativa>(KEY_CORRIDAS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_CORRIDAS, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: `Corrida corporativa marcada como ${status}`, modulo: "Corridas Corporativas", registroAfetado: `${all[idx].origem} → ${all[idx].destino}` });
    return all[idx];
  },
};

/* ─── Faturamento ────────────────────────────────────────────────────────── */

export type TipoFechamento = "MENSAL" | "QUINZENAL" | "SEMANAL";
export type StatusFatura = "ABERTA" | "EMITIDA" | "PAGA" | "ATRASADA" | "CANCELADA";

export const STATUS_FATURA: { value: StatusFatura; label: string }[] = [
  { value: "ABERTA", label: "Aberta" }, { value: "EMITIDA", label: "Emitida" }, { value: "PAGA", label: "Paga" },
  { value: "ATRASADA", label: "Atrasada" }, { value: "CANCELADA", label: "Cancelada" },
];

export interface Fatura {
  id: string;
  tenantId: string;
  empresaId: string;
  empresaNome: string;
  numero: string;
  periodoInicio: string;
  periodoFim: string;
  tipoFechamento: TipoFechamento;
  valor: number;
  status: StatusFatura;
  createdAt: string;
}

const KEY_FATURAS = "techdriver-corporativo-faturas";

export const faturasService = {
  async list(tenantId?: string): Promise<Fatura[]> {
    await delay();
    const all = readList<Fatura>(KEY_FATURAS);
    return (tenantId ? all.filter((f) => f.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Fatura, "id" | "numero" | "createdAt">, autor: string): Promise<Fatura> {
    await delay();
    const all = readList<Fatura>(KEY_FATURAS);
    const numero = `FAT-${new Date().getFullYear()}-${String(all.length + 1).padStart(5, "0")}`;
    const nova: Fatura = { ...payload, id: genId("fat"), numero, createdAt: new Date().toISOString() };
    all.unshift(nova);
    writeList(KEY_FATURAS, all);
    registrarAuditoriaCorporativo({ tenantId: nova.tenantId, autor, acao: "Criação de Fatura", modulo: "Faturamento", registroAfetado: nova.numero });
    return nova;
  },
  async updateStatus(id: string, status: StatusFatura, autor: string): Promise<Fatura | null> {
    await delay();
    const all = readList<Fatura>(KEY_FATURAS);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_FATURAS, all);
    registrarAuditoriaCorporativo({ tenantId: all[idx].tenantId, autor, acao: `Fatura marcada como ${status}`, modulo: "Faturamento", registroAfetado: all[idx].numero });
    return all[idx];
  },
};
