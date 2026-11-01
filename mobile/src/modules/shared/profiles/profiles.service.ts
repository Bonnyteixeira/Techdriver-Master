import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { resolveLoginResponse } from '@core/auth/auth.service';
import { LoginStep } from '@core/auth/auth.types';

export type PapelApp = 'DRIVER' | 'PASSENGER';

export interface PerfisDaConta {
  ativo: string;
  disponiveis: PapelApp[];
  podeCriarPassageiro: boolean;
  podeCriarMotorista: boolean;
}

// RN-075 / D8 — mesma conta com os perfis de passageiro e motorista.
export const profilesService = {
  async listar(): Promise<PerfisDaConta> {
    const { data } = await api.get(Endpoints.AUTH_PROFILES);
    return data.data;
  },

  // Troca o perfil ativo: o backend reemite a sessão com o novo papel (os
  // tokens antigos deixam de valer pela checagem de papel do servidor).
  async trocar(role: PapelApp): Promise<LoginStep> {
    const { data } = await api.post(Endpoints.AUTH_PROFILES_SWITCH, { role });
    return resolveLoginResponse(data?.data);
  },

  async criarPassageiro(termos: Array<{ documentType: string; versao: string }>): Promise<PerfisDaConta> {
    const { data } = await api.post(Endpoints.AUTH_PROFILES_PASSENGER, { termos });
    return data.data;
  },
};

// Conta de passageiro autenticada fazendo o cadastro de motorista (RN-075).
export function isContaExistente(user: { role?: string } | null | undefined): boolean {
  return user?.role === 'passenger';
}
