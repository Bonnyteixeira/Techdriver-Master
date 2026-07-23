// Módulo Corporativo (mobilidade empresarial) — real (backend/src/corporate).
// Empresas conveniadas, contratos, centros de custo, funcionários, regras de
// utilização, solicitações, corridas corporativas e faturamento.
import api from "./api";

/* ─── Auditoria (real, /audit-logs) ─────────────────────────────────────── */

export interface LogAuditoriaCorporativo {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

// Auditoria já é registrada pelo backend em toda mutação (AuditLogsService,
// resource: 'corporate') — não há mais nada pra registrar manualmente aqui.
export function registrarAuditoriaCorporativo(): void {}

const ACAO_LABEL: Record<string, string> = {
  CORPORATE_EMPRESA_CRIACAO: "Criação de Empresa", CORPORATE_EMPRESA_EDICAO: "Alteração de Empresa", CORPORATE_EMPRESA_EXCLUSAO: "Exclusão de Empresa",
  CORPORATE_CONTRATO_CRIACAO: "Criação de Contrato", CORPORATE_CONTRATO_EDICAO: "Alteração de Contrato", CORPORATE_CONTRATO_EXCLUSAO: "Exclusão de Contrato",
  CORPORATE_CENTRO_CUSTO_CRIACAO: "Criação de Centro de Custo", CORPORATE_CENTRO_CUSTO_EDICAO: "Alteração de Centro de Custo", CORPORATE_CENTRO_CUSTO_EXCLUSAO: "Exclusão de Centro de Custo",
  CORPORATE_FUNCIONARIO_CRIACAO: "Criação de Funcionário", CORPORATE_FUNCIONARIO_EDICAO: "Alteração de limites/dados do Funcionário", CORPORATE_FUNCIONARIO_EXCLUSAO: "Exclusão de Funcionário",
  CORPORATE_REGRAS_UTILIZACAO_EDICAO: "Atualização de Regras de Utilização",
  CORPORATE_SOLICITACAO_CRIACAO: "Criação de Solicitação",
  CORPORATE_CORRIDA_CRIACAO: "Registro de Corrida Corporativa",
  CORPORATE_FATURA_CRIACAO: "Criação de Fatura",
};
const MODULO_POR_PREFIXO: [string, string][] = [
  ["CORPORATE_EMPRESA", "Empresas"], ["CORPORATE_CONTRATO", "Contratos"], ["CORPORATE_CENTRO_CUSTO", "Centros de Custo"],
  ["CORPORATE_FUNCIONARIO", "Funcionários"], ["CORPORATE_REGRAS_UTILIZACAO", "Regras de Utilização"],
  ["CORPORATE_SOLICITACAO", "Solicitações"], ["CORPORATE_CORRIDA", "Corridas Corporativas"], ["CORPORATE_FATURA", "Faturamento"],
];

export const auditoriaCorporativoService = {
  async list(tenantId?: string): Promise<LogAuditoriaCorporativo[]> {
    const { data } = await api.get("/audit-logs", { params: { tenantId, limit: 200 } });
    return (data.data ?? [])
      .filter((l: any) => l.resource === "corporate")
      .map((l: any) => ({
        id: l.id, tenantId: l.tenantId ?? "", autor: l.userId ?? "—",
        acao: ACAO_LABEL[l.action] ?? l.action,
        modulo: MODULO_POR_PREFIXO.find(([p]) => l.action.startsWith(p))?.[1] ?? "Corporativo",
        registroAfetado: l.resourceId ?? "—",
        dataHora: l.createdAt,
      }));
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

function empresaFromApi(row: any): Empresa {
  return { ...row, limiteCredito: Number(row.limiteCredito) };
}

export const empresasService = {
  async list(tenantId?: string): Promise<Empresa[]> {
    const { data } = await api.get("/corporate/companies", { params: { tenantId } });
    return (data.data ?? []).map(empresaFromApi);
  },
  async create(payload: Omit<Empresa, "id" | "createdAt" | "updatedAt">, _autor?: string): Promise<Empresa> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/companies`, body);
    return empresaFromApi(data.data);
  },
  async update(id: string, payload: Partial<Empresa>, _autor?: string): Promise<Empresa | null> {
    const { data } = await api.patch(`/corporate/companies/${id}`, payload);
    return empresaFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/corporate/companies/${id}`);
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

function contratoFromApi(row: any): Contrato {
  return { ...row, valorContratado: Number(row.valorContratado) };
}

export const contratosService = {
  async list(tenantId?: string): Promise<Contrato[]> {
    const { data } = await api.get("/corporate/contracts", { params: { tenantId } });
    return (data.data ?? []).map(contratoFromApi);
  },
  async create(payload: Omit<Contrato, "id" | "createdAt"> & { empresaNome?: string }, _autor?: string): Promise<Contrato> {
    const { tenantId, empresaNome, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/contracts`, body);
    return contratoFromApi(data.data);
  },
  async update(id: string, payload: Partial<Contrato>, _autor?: string): Promise<Contrato | null> {
    const { empresaNome, ...body } = payload as any;
    const { data } = await api.patch(`/corporate/contracts/${id}`, body);
    return contratoFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/corporate/contracts/${id}`);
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

export const centrosCustoService = {
  async list(tenantId?: string): Promise<CentroCusto[]> {
    const { data } = await api.get("/corporate/cost-centers", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<CentroCusto, "id" | "createdAt"> & { empresaNome?: string }, _autor?: string): Promise<CentroCusto> {
    const { tenantId, empresaNome, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/cost-centers`, body);
    return data.data;
  },
  async update(id: string, payload: Partial<CentroCusto>, _autor?: string): Promise<CentroCusto | null> {
    const { empresaNome, ...body } = payload as any;
    const { data } = await api.patch(`/corporate/cost-centers/${id}`, body);
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/corporate/cost-centers/${id}`);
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

function funcionarioFromApi(row: any): FuncionarioCorporativo {
  return { ...row, limiteValorDiario: Number(row.limiteValorDiario), limiteValorMensal: Number(row.limiteValorMensal) };
}

export const funcionariosCorporativosService = {
  async list(tenantId?: string): Promise<FuncionarioCorporativo[]> {
    const { data } = await api.get("/corporate/employees", { params: { tenantId } });
    return (data.data ?? []).map(funcionarioFromApi);
  },
  async create(payload: Omit<FuncionarioCorporativo, "id" | "createdAt"> & { empresaNome?: string; centroCustoNome?: string }, _autor?: string): Promise<FuncionarioCorporativo> {
    const { tenantId, empresaNome, centroCustoNome, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/employees`, body);
    return funcionarioFromApi(data.data);
  },
  async update(id: string, payload: Partial<FuncionarioCorporativo>, _autor?: string): Promise<FuncionarioCorporativo | null> {
    const { empresaNome, centroCustoNome, ...body } = payload as any;
    const { data } = await api.patch(`/corporate/employees/${id}`, body);
    return funcionarioFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/corporate/employees/${id}`);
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

export const regrasUtilizacaoService = {
  async get(empresaId: string, tenantId: string): Promise<RegraUtilizacao> {
    const { data } = await api.get(`/corporate/usage-rules/${empresaId}`, { params: { tenantId } });
    return data.data;
  },
  async update(regra: RegraUtilizacao, _autor?: string): Promise<RegraUtilizacao> {
    const { data } = await api.patch(`/corporate/usage-rules/${regra.empresaId}`, regra);
    return data.data;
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

export const solicitacoesService = {
  async list(tenantId?: string): Promise<Solicitacao[]> {
    const { data } = await api.get("/corporate/ride-requests", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Solicitacao, "id" | "createdAt" | "status"> & { empresaNome?: string; funcionarioNome?: string }, _autor?: string): Promise<Solicitacao> {
    const { tenantId, empresaNome, funcionarioNome, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/ride-requests`, body);
    return data.data;
  },
  async updateStatus(id: string, status: StatusSolicitacao, _autor?: string): Promise<Solicitacao | null> {
    const { data } = await api.patch(`/corporate/ride-requests/${id}/status`, { status });
    return data.data;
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

function corridaFromApi(row: any): CorridaCorporativa {
  return { ...row, valor: Number(row.valor) };
}

export const corridasCorporativasService = {
  async list(tenantId?: string): Promise<CorridaCorporativa[]> {
    const { data } = await api.get("/corporate/rides", { params: { tenantId } });
    return (data.data ?? []).map(corridaFromApi);
  },
  async create(payload: Omit<CorridaCorporativa, "id" | "createdAt"> & { empresaNome?: string; funcionarioNome?: string; centroCustoNome?: string }, _autor?: string): Promise<CorridaCorporativa> {
    const { tenantId, empresaNome, funcionarioNome, centroCustoNome, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/rides`, body);
    return corridaFromApi(data.data);
  },
  async updateStatus(id: string, status: StatusCorridaCorporativa, _autor?: string): Promise<CorridaCorporativa | null> {
    const { data } = await api.patch(`/corporate/rides/${id}/status`, { status });
    return corridaFromApi(data.data);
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

function faturaFromApi(row: any): Fatura {
  return { ...row, valor: Number(row.valor) };
}

export const faturasService = {
  async list(tenantId?: string): Promise<Fatura[]> {
    const { data } = await api.get("/corporate/invoices", { params: { tenantId } });
    return (data.data ?? []).map(faturaFromApi);
  },
  async create(payload: Omit<Fatura, "id" | "numero" | "createdAt"> & { empresaNome?: string }, _autor?: string): Promise<Fatura> {
    const { tenantId, empresaNome, ...body } = payload;
    const { data } = await api.post(`/corporate/${tenantId}/invoices`, body);
    return faturaFromApi(data.data);
  },
  async updateStatus(id: string, status: StatusFatura, _autor?: string): Promise<Fatura | null> {
    const { data } = await api.patch(`/corporate/invoices/${id}/status`, { status });
    return faturaFromApi(data.data);
  },
};
