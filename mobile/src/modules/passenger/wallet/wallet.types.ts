// Módulo Carteira — dono real da função de recarga (a tela de Solicitar
// Corrida só lê o saldo pra decidir a forma de pagamento, nunca recarrega).
// Recarga real só via Pix — cobrança de cartão nunca foi ligada ao gateway
// em nenhum lugar do sistema (ver backend WalletTopup entity).
export interface WalletBalanceDto {
  wallet: { id: string; balance: number; balanceBlocked: number };
}

export type WalletTransactionType = 'CREDITO' | 'DEBITO' | 'SAQUE' | 'ESTORNO' | 'COMISSAO' | 'ROYALTY' | 'BONUS';
export type WalletTransactionStatus = 'PENDENTE' | 'CONCLUIDO' | 'FALHA' | 'CANCELADO';

export interface WalletTransactionDto {
  id: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  status: WalletTransactionStatus;
  description: string | null;
  createdAt: string;
}

export interface WalletTopupDto {
  id: string;
  amount: number;
  status: 'PENDENTE' | 'APROVADO' | 'CANCELADO';
  pixQrCode: string | null;
  pixPayload: string | null;
}
