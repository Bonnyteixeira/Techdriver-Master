import { api } from './api';
import type { Carteira, Transacao } from '../types';

export const carteiraService = {
  async obterSaldo(): Promise<Carteira> {
    const { data } = await api.get<Carteira>('/wallets/balance');
    return data;
  },

  async listarTransacoes(pagina = 1, limite = 20): Promise<Transacao[]> {
    const { data } = await api.get<Transacao[]>('/wallets/transactions', {
      params: { page: pagina, limit: limite },
    });
    return data;
  },

  async solicitarSaque(valor: number, chavePix: string): Promise<void> {
    await api.post('/wallets/withdraw', { valor, chavePix });
  },
};
