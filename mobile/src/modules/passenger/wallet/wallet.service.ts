import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { WalletBalanceDto, WalletTransactionDto, WalletTopupDto } from './wallet.types';

// Módulo Carteira — único lugar do app que sabe recarregar saldo. A tela de
// Solicitar Corrida só lê saldo (rideRequestService.getWallet), nunca chama
// criarRecargaPix.
export const walletService = {
  async getWallet(): Promise<WalletBalanceDto> {
    const { data } = await api.get(Endpoints.PASSENGER_WALLET);
    return data.data;
  },

  async getTransactions(page = 1, limit = 20): Promise<{ data: WalletTransactionDto[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const { data } = await api.get(Endpoints.PASSENGER_WALLET_TRANSACTIONS, { params: { page, limit } });
    return data.data;
  },

  // Recarga real via Pix — confirmação é sempre via webhook do gateway
  // (WebhooksService), nunca instantânea no app.
  async criarRecargaPix(amount: number): Promise<WalletTopupDto> {
    const { data } = await api.post(Endpoints.PASSENGER_WALLET_TOPUP_PIX, { amount });
    return data.data;
  },
};
