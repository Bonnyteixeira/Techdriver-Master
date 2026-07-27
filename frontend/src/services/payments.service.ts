import api from "./api";

export type PaymentMethod =
  | "CARTAO_CREDITO"
  | "CARTAO_DEBITO"
  | "PIX"
  | "DINHEIRO"
  | "CARTEIRA"
  | "BOLETO";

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
  passengerId: string;
  driverId: string | null;
  amount: number;
  driverAmount: number;
  platformFee: number;
  method: PaymentMethod;
  status: PaymentStatus;
  externalId: string | null;
  asaasPaymentId: string | null;
  asaasCustomerId: string | null;
  pixPayload: string | null;
  pixQrCode: string | null;
  refundReason: string | null;
  boletoUrl: string | null;
  boletoLinhaDigitavel: string | null;
  boletoVencimento: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listarPagamentos(params?: {
  tenantId?: string;
  status?: PaymentStatus;
  method?: PaymentMethod;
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

export async function reprocessarPagamento(id: string): Promise<Payment> {
  const { data } = await api.post(`/payments/${id}/reprocess`);
  return data.data as Payment;
}

export interface GatewayStatus {
  gatewayStatus: string;
  gatewayValue: number;
}

export async function consultarGateway(id: string): Promise<GatewayStatus | null> {
  const { data } = await api.get(`/payments/${id}/gateway-status`);
  return data.data as GatewayStatus | null;
}

export interface PaymentsStats {
  total: string | null;
  count: string | null;
}

export async function estatisticasPagamentos(tenantId?: string): Promise<PaymentsStats> {
  const { data } = await api.get("/payments/stats", { params: { tenantId } });
  return (data.data ?? data) as PaymentsStats;
}
