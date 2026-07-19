import api from "./api";

export interface Wallet {
  id: string;
  ownerId: string;
  ownerType: "DRIVER" | "TENANT";
  tenantId: string;
  balance: number;
  balanceBlocked: number;
  pixKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WalletTransaction {
  id: string;
  walletId: string;
  tenantId: string;
  type: "CREDITO" | "DEBITO" | "SAQUE" | "ESTORNO" | "COMISSAO" | "ROYALTY";
  amount: number;
  status: "PENDENTE" | "CONCLUIDO" | "FALHA" | "CANCELADO";
  referenceId: string | null;
  description: string | null;
  createdAt: string;
}

export async function buscarCarteira(ownerId: string): Promise<Wallet> {
  const { data } = await api.get("/wallets/balance", { params: { ownerId } });
  return data.data as Wallet;
}

export async function listarTransacoes(walletId: string, params?: {
  page?: number;
  limit?: number;
}): Promise<{ data: WalletTransaction[]; meta: object }> {
  const { data } = await api.get(`/wallets/${walletId}/transactions`, { params });
  return data;
}

export async function solicitarSaque(walletId: string, amount: number, pixKey: string, description?: string): Promise<WalletTransaction> {
  const { data } = await api.post("/wallets/withdraw", { walletId, amount, pixKey, description });
  return data.data as WalletTransaction;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

/** Extrato financeiro em rede (multi-tenant) — Repasses / Extrato / Fluxo de Caixa do módulo Financeiro. */
export async function listarTransacoesRede(params?: {
  tenantId?: string;
  type?: WalletTransaction["type"];
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<WalletTransaction>> {
  const { data } = await api.get("/wallets/transactions", { params });
  return data as PaginatedResponse<WalletTransaction>;
}

export interface WalletStats {
  entradas: number;
  saidas: number;
  saldoLiquido: number;
  porTipo: Record<string, number>;
}

export async function estatisticasCarteiras(tenantId?: string): Promise<WalletStats> {
  const { data } = await api.get("/wallets/stats", { params: { tenantId } });
  return data.data as WalletStats;
}
