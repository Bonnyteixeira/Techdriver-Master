// Módulo Carteira — dono real da função de recarga (a tela de Solicitar
// Corrida só lê o saldo pra decidir a forma de pagamento, nunca recarrega).
// Recarga real só via Pix — cobrança de cartão nunca foi ligada ao gateway
// em nenhum lugar do sistema (ver backend WalletTopup entity).
export interface WalletBalanceDto {
  wallet: { id: string; balance: number; balanceBlocked: number };
  usarCarteiraAutomaticamente: boolean;
  cashback: { acumulado: number; disponivel: number; utilizado: number };
}

// CASHBACK — novo valor real (backend/src/marketing MarketingService.
// aplicarCashbackSeElegivel credita a carteira via WalletsService.creditSettlement,
// nunca fica só no texto da descrição).
export type WalletTransactionType = 'CREDITO' | 'DEBITO' | 'SAQUE' | 'ESTORNO' | 'COMISSAO' | 'ROYALTY' | 'BONUS' | 'CASHBACK';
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

// Espelha backend/src/cupons/entities/cupom.entity.ts — só os campos que a
// Carteira precisa mostrar, nunca os campos de gestão (limites de uso,
// contadores) que são coisa de admin.
export interface WalletCouponDto {
  id: string;
  codigo: string;
  descricao: string | null;
  tipoDesconto: 'PERCENTUAL' | 'VALOR_FIXO';
  valorDesconto: number;
  validoAte: string | null;
}
