import api from "./api";

export type PaymentMethod =
  | "CARTAO_CREDITO"
  | "CARTAO_DEBITO"
  | "PIX"
  | "DINHEIRO"
  | "CARTEIRA";

export type PaymentStatus =
  | "PENDENTE"
  | "PROCESSANDO"
  | "APROVADO"
  | "RECUSADO"
  | "ESTORNADO"
  | "CANCELADO";

export interface Payment {
  id: string;
  rideId: string;
  tenantId: string;
  passageiroId: string;
  motoristaId: string;
  amount: number;
  driverAmount: number;
  platformFee: number;
  method: PaymentMethod;
  status: PaymentStatus;
  externalId: string | null;
  refundReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listarPagamentos(params?: {
  tenantId?: string;
  status?: PaymentStatus;
  page?: number;
  limit?: number;
}): Promise<{ data: Payment[]; meta: object }> {
  const { data } = await api.get("/payments", { params });
  return data;
}

export async function buscarPagamento(id: string): Promise<Payment> {
  const { data } = await api.get(`/payments/${id}`);
  return data.data as Payment;
}

export async function estornarPagamento(id: string, reason: string): Promise<Payment> {
  const { data } = await api.post(`/payments/${id}/refund`, { reason });
  return data.data as Payment;
}

export interface PaymentsStats {
  total: string | null;
  count: string | null;
}

export async function estatisticasPagamentos(tenantId?: string): Promise<PaymentsStats> {
  const { data } = await api.get("/payments/stats", { params: { tenantId } });
  return (data.data ?? data) as PaymentsStats;
}
