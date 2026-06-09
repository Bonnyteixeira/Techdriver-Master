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
  const { data } = await api.get(`/wallets/${ownerId}`);
  return data.data as Wallet;
}

export async function listarTransacoes(walletId: string, params?: {
  page?: number;
  limit?: number;
}): Promise<{ data: WalletTransaction[]; meta: object }> {
  const { data } = await api.get(`/wallets/${walletId}/transactions`, { params });
  return data;
}

export async function solicitarSaque(walletId: string, amount: number, pixKey: string): Promise<WalletTransaction> {
  const { data } = await api.post(`/wallets/${walletId}/withdraw`, { amount, pixKey });
  return data.data as WalletTransaction;
}
