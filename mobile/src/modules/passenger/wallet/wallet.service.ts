import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { normalizarCarteira, normalizarTransacoes } from '@shared/utils/decimaisDaApi';
import { WalletBalanceDto, WalletTransactionDto, WalletTopupDto, WalletCouponDto } from './wallet.types';

// Módulo Carteira — único lugar do app que sabe recarregar saldo. A tela de
// Solicitar Corrida só lê saldo (rideRequestService.getWallet), nunca chama
// criarRecargaPix.
export const walletService = {
  async getWallet(): Promise<WalletBalanceDto> {
    const { data } = await api.get(Endpoints.PASSENGER_WALLET);
    return normalizarCarteira(data.data);
  },

  async getTransactions(page = 1, limit = 20): Promise<{ data: WalletTransactionDto[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const { data } = await api.get(Endpoints.PASSENGER_WALLET_TRANSACTIONS, { params: { page, limit } });
    return data.data ? { ...data.data, data: normalizarTransacoes(data.data.data) } : data.data;
  },

  // Recarga real via Pix — confirmação é sempre via webhook do gateway
  // (WebhooksService), nunca instantânea no app.
  async criarRecargaPix(amount: number): Promise<WalletTopupDto> {
    const { data } = await api.post(Endpoints.PASSENGER_WALLET_TOPUP_PIX, { amount });
    return data.data;
  },

  async getCoupons(): Promise<WalletCouponDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_WALLET_COUPONS);
    return data.data;
  },

  // "Usar saldo automaticamente" — só a preferência (ver comentário em
  // backend Passageiro.usarCarteiraAutomaticamente); não muda como a corrida
  // é cobrada.
  async setUsoAutomatico(ativo: boolean): Promise<{ usarCarteiraAutomaticamente: boolean }> {
    const { data } = await api.patch(Endpoints.PASSENGER_WALLET_AUTO_USE, { ativo });
    return data.data;
  },
};
