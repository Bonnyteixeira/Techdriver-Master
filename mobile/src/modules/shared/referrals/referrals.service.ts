import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// Centro de Indicações — tela compartilhada entre motorista e passageiro
// (mobile/src/modules/shared/referrals). GET/POST /referrals/me* já é uma
// rota única pros dois perfis (backend/src/referrals/referrals.controller.ts
// resolve driver_referrals ou passenger_referrals pelo `role` do JWT) — ao
// contrário de FAQ/SOS, este service não precisa de `base`/factory nenhuma.
// Status do funil espelha DriverReferralStatus/PassengerReferralStatus
// (backend/src/referrals/entities/*-referral.entity.ts — mesmos valores).
export type ReferralStatus = 'CADASTRADO' | 'EM_ANALISE' | 'APROVADO' | 'BONIFICADO' | 'REJEITADO';

export type ReferralRecompensaTipo = 'CUPOM' | 'CASHBACK' | 'BONUS_FINANCEIRO';

export interface ReferralResumo {
  codigo: string;
  link: string;
  totalIndicacoes: number;
  aprovados: number;
  ganhos: { total: number; disponivel: number; pendente: number };
  programaAtivo: boolean;
  comoFunciona: string;
  campanha: { nome: string; recompensaTipo: ReferralRecompensaTipo; recompensaValor: number } | null;
}

export interface ReferralHistoricoItem {
  id: string;
  nome: string;
  fotoUrl: string | null;
  tipo: 'MOTORISTA' | 'PASSAGEIRO';
  dataCadastro: string;
  dataAprovacao: string | null;
  status: ReferralStatus;
  valor: number | null;
  dataPagamento: string | null;
  observacoes: string | null;
}

export interface ReferralHistoricoFiltros {
  status?: ReferralStatus;
  page?: number;
  limit?: number;
}

export interface ReferralCompartilhamento {
  code: string;
  link: string;
  message: string;
}

export const referralsService = {
  async getResumo(): Promise<ReferralResumo> {
    const { data } = await api.get(Endpoints.REFERRALS_ME);
    return data.data as ReferralResumo;
  },

  async getHistorico(filtros: ReferralHistoricoFiltros = {}) {
    const { data } = await api.get(Endpoints.REFERRALS_ME_HISTORICO, { params: filtros });
    return data as { data: ReferralHistoricoItem[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },

  async registrarCompartilhamento(): Promise<ReferralCompartilhamento> {
    const { data } = await api.post(Endpoints.REFERRALS_ME_COMPARTILHAR);
    return data.data as ReferralCompartilhamento;
  },
};
