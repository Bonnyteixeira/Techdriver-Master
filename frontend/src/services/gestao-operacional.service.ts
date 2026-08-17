// Gestão Operacional — como o dinheiro recebido é distribuído (distinto do
// Payment Routing Engine / Motor de Recebimento, que resolve só "como o
// dinheiro entra"). Complementa Financeiro/Pagamentos/Franquias, não substitui.
import api from "./api";

// ─── Carteiras ──────────────────────────────────────────────────────────

export interface Wallet {
  id: string; ownerId: string; ownerType: "DRIVER" | "TENANT"; tenantId: string;
  balance: number; balanceBlocked: number; pixKey: string | null;
}

export interface ResumoMotorista {
  wallet: Wallet; totalRecebido: number; totalSacado: number; ultimoSaque: string | null;
}

export interface WalletTransaction {
  id: string; walletId: string; tenantId: string;
  type: "CREDITO" | "DEBITO" | "SAQUE" | "ESTORNO" | "COMISSAO" | "ROYALTY";
  amount: number; balanceAfter: number; status: "PENDENTE" | "CONCLUIDO" | "FALHA" | "CANCELADO";
  description: string | null; referenceId: string | null; createdAt: string;
}

export interface ResumoFranquia { saldo: number; receitaTotal: number; repasses: number; royalties: number }
export interface ResumoMatriz { receitaPlataforma: number; royalties: number; mensalidades: number }

export const carteirasService = {
  async saldo(ownerId: string): Promise<Wallet> {
    const { data } = await api.get("/wallets/balance", { params: { ownerId } });
    return data.data;
  },
  async resumoMotorista(driverId: string): Promise<ResumoMotorista> {
    const { data } = await api.get(`/wallets/motorista/${driverId}/resumo`);
    return data.data;
  },
  async resumoFranquia(tenantId: string): Promise<ResumoFranquia> {
    const { data } = await api.get(`/wallets/franquia/${tenantId}/resumo`);
    return data.data;
  },
  async resumoMatriz(): Promise<ResumoMatriz> {
    const { data } = await api.get("/wallets/matriz/resumo");
    return data.data;
  },
  async extrato(tenantId?: string, page = 1, limit = 20) {
    const { data } = await api.get("/wallets/transactions", { params: { tenantId, page, limit } });
    return data;
  },
  // Extrato de UMA carteira específica (ex.: motoristas/visualizar) — distinto
  // de extrato() acima, que é o ledger em rede (multi-tenant) do módulo Financeiro.
  async transacoesCarteira(walletId: string, page = 1, limit = 10) {
    const { data } = await api.get(`/wallets/${walletId}/transactions`, { params: { page, limit } });
    return data as { data: WalletTransaction[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },
  async ajustarSaldo(walletId: string, amount: number, motivo: string) {
    const { data } = await api.post("/wallets/ajustar-saldo", { walletId, amount, motivo });
    return data.data;
  },
  async bloquearSaldo(walletId: string, amount: number, motivo: string) {
    const { data } = await api.post("/wallets/bloquear-saldo", { walletId, amount, motivo });
    return data.data;
  },
  async liberarSaldo(walletId: string, amount: number) {
    const { data } = await api.post("/wallets/liberar-saldo", { walletId, amount });
    return data.data;
  },
};

// ─── Saques ─────────────────────────────────────────────────────────────

export type WithdrawalStatus = "SOLICITADO" | "EM_ANALISE" | "APROVADO" | "PROCESSANDO" | "PAGO" | "REJEITADO";

export interface WithdrawalRequest {
  id: string; tenantId: string; driverId: string; motoristaNome: string; motoristaCpf: string;
  amount: number; pixKey: string; status: WithdrawalStatus; motivoRejeicao: string | null;
  createdAt: string; aprovadoEm: string | null; processadoEm: string | null; pagoEm: string | null;
}

export const saquesService = {
  async list(tenantId?: string, status?: WithdrawalStatus, page = 1, limit = 20) {
    const { data } = await api.get("/withdrawal-requests", { params: { tenantId, status, page, limit } });
    return data as { data: WithdrawalRequest[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },
  async stats(tenantId?: string) {
    const { data } = await api.get("/withdrawal-requests/stats", { params: { tenantId } });
    return data.data as { pendentesValor: number; pendentesCount: number; pagosValor: number; pagosCount: number };
  },
  async solicitar(driverId: string, amount: number, pixKey?: string) {
    const { data } = await api.post("/withdrawal-requests", { driverId, amount, pixKey });
    return data.data as WithdrawalRequest;
  },
  async emAnalise(id: string) { const { data } = await api.patch(`/withdrawal-requests/${id}/em-analise`); return data.data; },
  async aprovar(id: string) { const { data } = await api.patch(`/withdrawal-requests/${id}/aprovar`); return data.data; },
  async rejeitar(id: string, motivo: string) { const { data } = await api.patch(`/withdrawal-requests/${id}/rejeitar`, { motivo }); return data.data; },
  async processar(id: string) { const { data } = await api.patch(`/withdrawal-requests/${id}/processar`); return data.data; },
  async pagar(id: string) { const { data } = await api.patch(`/withdrawal-requests/${id}/pagar`); return data.data; },
};

// ─── Regras Operacionais ────────────────────────────────────────────────

export type ModeloOperacao = "ASSINATURA" | "PERCENTUAL" | "DIARIA" | "HIBRIDO";
export type ModoSaque = "MANUAL" | "SEMIAUTOMATICO" | "AUTOMATICO";
export type TimingRepasse = "IMEDIATO" | "DIARIO" | "SEMANAL" | "MENSAL";

export interface OperationalRule {
  id: string; tenantId: string | null; categoria: string | null; cidade: string | null;
  modeloOperacao: ModeloOperacao;
  percentualMotorista: number; percentualFranquia: number; percentualMatriz: number;
  modoSaque: ModoSaque;
  limiteDiario: number | null; limiteSemanal: number | null; limiteMensal: number | null;
  quantidadeMaximaSaques: number | null; horarioInicioSaque: string | null; horarioFimSaque: string | null;
  valorMinimoAprovacao: number | null;
  timingRepasse: TimingRepasse;
  bloqueioSemDocumento: boolean; bloqueioAssinaturaVencida: boolean; bloqueioDiariaAtrasada: boolean; bloqueioContaSuspensa: boolean;
  ativo: boolean;
}

export const regrasOperacionaisService = {
  async list(tenantId?: string): Promise<OperationalRule[]> {
    const { data } = await api.get("/operational-rules", { params: { tenantId } });
    return data.data;
  },
  async upsert(payload: Partial<OperationalRule>, tenantId?: string): Promise<OperationalRule> {
    const { data } = await api.post("/operational-rules", payload, { params: { tenantId } });
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/operational-rules/${id}`);
  },
};

// ─── Liquidação ─────────────────────────────────────────────────────────

export type PeriodoLiquidacao = "diario" | "semanal" | "mensal";

export interface LiquidacaoRelatorio {
  periodo: PeriodoLiquidacao; inicio: string; fim: string;
  receita: number; repasses: number; saques: number; royalties: number;
  assinaturas: { quantidade: number; valor: number }; diarias: number;
}

export const liquidacaoService = {
  async relatorio(periodo: PeriodoLiquidacao, data?: string, tenantId?: string): Promise<LiquidacaoRelatorio> {
    const { data: res } = await api.get("/liquidacao/relatorio", { params: { periodo, data, tenantId } });
    return res.data;
  },
};

// ─── Dashboard Operacional ──────────────────────────────────────────────

export interface IndicadoresOperacionais {
  saldoTotalOperacional: number; saldoMotoristas: number; saldoFranquia: number; saldoMatriz: number;
  saquesPendentes: { valor: number; quantidade: number }; saquesProcessados: { valor: number; quantidade: number };
  assinaturasAtivas: number; assinaturasInadimplentes: number;
  diariasPagas: { valor: number; quantidade: number }; diariasPendentes: { valor: number; quantidade: number };
  receitaOperacional: number; receitaFranquia: number; receitaMatriz: number;
}

export interface SeriesOperacionais {
  receitaPorPeriodo: { data: string; valor: number }[];
  saquesPorPeriodo: { data: string; valor: number }[];
  repassesPorPeriodo: { data: string; valor: number }[];
  assinaturasPorPeriodo: { data: string; valor: number }[];
  diariasPorPeriodo: { data: string; valor: number }[];
}

export const dashboardOperacionalService = {
  async indicadores(tenantId?: string): Promise<IndicadoresOperacionais> {
    const { data } = await api.get("/operational-dashboard/indicadores", { params: { tenantId } });
    return data.data;
  },
  async series(tenantId?: string): Promise<SeriesOperacionais> {
    const { data } = await api.get("/operational-dashboard/series", { params: { tenantId } });
    return data.data;
  },
};
