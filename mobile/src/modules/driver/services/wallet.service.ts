import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { normalizarCarteira, normalizarTransacoes } from '@shared/utils/decimaisDaApi';

export type ExtratoStatusFilter = 'FINALIZADA' | 'CANCELADA' | undefined;
export type ExtratoPeriodo = 'hoje' | 'semana' | 'mes' | undefined;

// Mesmos filtros aceitos por GET /wallets/me/transactions (ver ExtratoFiltros
// em wallets.service.ts) — dataInicial/dataFinal só pro filtro "Personalizado".
export interface ExtratoFiltros {
  periodo?: ExtratoPeriodo;
  dataInicial?: string;
  dataFinal?: string;
  type?: string;
}

export type ModeloOperacao = 'ASSINATURA' | 'PERCENTUAL' | 'DIARIA' | 'HIBRIDO';
export type TimingRepasse = 'IMEDIATO' | 'DIARIO' | 'SEMANAL' | 'MENSAL';

export interface ModalidadeOperacional {
  modeloOperacao: ModeloOperacao;
  percentualMotorista: number;
  timingRepasse: TimingRepasse;
}

export const walletService = {
  async getMinhaCarteira() {
    const { data } = await api.get(Endpoints.WALLET_ME);
    return normalizarCarteira(data.data) as {
      wallet: { id: string; balance: number; balanceBlocked: number; pixKey: string | null };
      totalRecebido: number;
      totalSacado: number;
      ultimoSaque: string | null;
    };
  },

  async getExtrato(page = 1, limit = 20, filtros: ExtratoFiltros = {}) {
    const { data } = await api.get(Endpoints.WALLET_ME_TRANSACTIONS, { params: { ...filtros, page, limit } });
    return { ...data, data: normalizarTransacoes(data?.data) } as { data: any[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },

  async solicitarSaque(amount: number, pixKey?: string) {
    const { data } = await api.post(Endpoints.WALLET_ME_WITHDRAW, { amount, pixKey });
    return data.data;
  },

  async getMinhasSolicitacoes(page = 1, limit = 10) {
    const { data } = await api.get(Endpoints.WALLET_ME_WITHDRAWALS, { params: { page, limit } });
    return data as { data: any[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },

  async getModalidade() {
    const { data } = await api.get(Endpoints.OPERATIONAL_RULES_ME);
    return data.data as ModalidadeOperacional;
  },
};
