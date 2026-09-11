// Central de Atendimento — cliente da API real (backend/src/central-atendimento).
// Substitui o antigo central-atendimento-mock.service.ts (localStorage), removido
// na remediação de 2026-09. Toda persistência é multi-tenant, auditada e
// observável no servidor. Sem Convênios (regra oficial: Telefone + WhatsApp).

import api from "./api";
import type { PagamentoMetodo, CorridaStatus } from "./corridas.service";

export type CanalAtendimento = "TELEFONE" | "WHATSAPP";
export type TipoSolicitacao = "IMEDIATA" | "AGENDADA";
export type TipoDestinoAtendimento = "CORRIDA" | "AGENDAMENTO";
export type StatusAtendimento = "ATIVO" | "CANCELADO";

export interface Atendimento {
  id: string;
  tenantId: string;
  corridaId: string;
  tipoDestino: TipoDestinoAtendimento;
  operadorUserId: string;
  canal: CanalAtendimento;
  clienteNome: string;
  clienteTelefone: string;
  passageiroId: string | null;
  categoriaId: string | null;
  valorEstimado: number;
  observacoes: string | null;
  status: StatusAtendimento;
  cancelamentoMotivo: string | null;
  criadoEm: string;
  /** Preenchidos só na listagem — dados resolvidos no servidor. */
  operadorNome?: string | null;
  corridaStatus?: CorridaStatus | null;
  valorFaturado?: number | null;
}

export interface CriarAtendimentoPayload {
  canal: CanalAtendimento;
  clienteNome: string;
  clienteTelefone: string;
  whatsapp?: string;
  clienteFrequenteId?: string;
  categoriaId: string;
  origemEndereco: string;
  origemLat: number;
  origemLng: number;
  destinoEndereco: string;
  destinoLat: number;
  destinoLng: number;
  pagamentoMetodo?: PagamentoMetodo;
  serviceOptionIds?: string[];
  observacoes?: string;
  tipo: TipoSolicitacao;
  dataAgendamento?: string;
  horaAgendamento?: string;
  tenantId?: string;
}

export interface ClienteFrequente {
  id: string;
  tenantId: string;
  nome: string;
  telefone: string;
  whatsapp: string | null;
  enderecoPrincipal: string;
  enderecoSecundario: string | null;
  observacoes: string | null;
  passageiroId: string | null;
  ativo: boolean;
  createdAt: string;
  qtdCorridas: number;
  ultimoAtendimento: string | null;
}

export interface ConfiguracaoAtendimento {
  tenantId: string;
  permitirTelefone: boolean;
  permitirWhatsapp: boolean;
  permitirAgendamento: boolean;
  cadastroAutomaticoCliente: boolean;
  historicoEnderecos: boolean;
  enderecosFavoritos: boolean;
}

export type PeriodoDashboard = "Hoje" | "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";

export interface DashboardCentral {
  periodo: PeriodoDashboard;
  indicadores: {
    atendimentosHoje: number;
    corridasSolicitadas: number;
    corridasEmAndamento: number;
    corridasFinalizadas: number;
    corridasAgendadas: number;
    clientesFrequentes: number;
    tempoMedioMinutos: number | null;
  };
  serie: { label: string; value: number }[];
  solicitacoesPorCanal: { canal: CanalAtendimento; total: number }[];
  corridasPorCategoria: { categoriaId: string; categoria: string; total: number }[];
}

interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

const BASE = "/central-atendimento";

export const centralAtendimentoService = {
  async dashboard(tenantId?: string, periodo?: PeriodoDashboard): Promise<DashboardCentral> {
    const { data } = await api.get(`${BASE}/dashboard`, { params: { tenantId, periodo } });
    return data.data as DashboardCentral;
  },

  async criarAtendimento(payload: CriarAtendimentoPayload): Promise<Atendimento> {
    const { data } = await api.post(`${BASE}/atendimentos`, payload);
    return data.data as Atendimento;
  },

  async listarAtendimentos(params: {
    tenantId?: string;
    operadorUserId?: string;
    clienteNome?: string;
    clienteTelefone?: string;
    dataInicial?: string;
    dataFinal?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<Paginated<Atendimento>> {
    const { data } = await api.get(`${BASE}/atendimentos`, { params });
    return data as Paginated<Atendimento>;
  },

  async cancelarAtendimento(id: string, motivo: string): Promise<Atendimento> {
    const { data } = await api.patch(`${BASE}/atendimentos/${id}/cancelar`, { motivo });
    return data.data as Atendimento;
  },
};

export const clientesFrequentesService = {
  async list(tenantId?: string, busca?: string): Promise<ClienteFrequente[]> {
    const { data } = await api.get(`${BASE}/clientes-frequentes`, { params: { tenantId, busca } });
    return data.data as ClienteFrequente[];
  },
  async create(payload: {
    nome: string; telefone: string; whatsapp?: string;
    enderecoPrincipal: string; enderecoSecundario?: string; observacoes?: string; tenantId?: string;
  }): Promise<ClienteFrequente> {
    const { data } = await api.post(`${BASE}/clientes-frequentes`, payload);
    return data.data as ClienteFrequente;
  },
  async update(id: string, payload: Partial<{
    nome: string; telefone: string; whatsapp: string;
    enderecoPrincipal: string; enderecoSecundario: string; observacoes: string; ativo: boolean;
  }>): Promise<ClienteFrequente> {
    const { data } = await api.patch(`${BASE}/clientes-frequentes/${id}`, payload);
    return data.data as ClienteFrequente;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`${BASE}/clientes-frequentes/${id}`);
  },
};

export const configuracoesAtendimentoService = {
  async get(tenantId?: string): Promise<ConfiguracaoAtendimento> {
    const { data } = await api.get(`${BASE}/configuracao`, { params: { tenantId } });
    return data.data as ConfiguracaoAtendimento;
  },
  async update(payload: Partial<ConfiguracaoAtendimento> & { tenantId?: string }): Promise<ConfiguracaoAtendimento> {
    const { data } = await api.patch(`${BASE}/configuracao`, payload);
    return data.data as ConfiguracaoAtendimento;
  },
};

/** Exportação CSV — gerada e AUDITADA no servidor (auditoria A-A5). */
export async function exportarAtendimentosCsv(
  recurso: "atendimentos" | "clientes-frequentes",
  filtros: { dataInicial?: string; dataFinal?: string; tenantId?: string } = {},
): Promise<void> {
  const res = await api.post(`${BASE}/exportar`, { recurso, ...filtros }, { responseType: "blob" });
  const disposition = String(res.headers["content-disposition"] ?? "");
  const nome = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? `${recurso}-${new Date().toISOString().slice(0, 10)}.csv`;
  const url = URL.createObjectURL(res.data as Blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}
