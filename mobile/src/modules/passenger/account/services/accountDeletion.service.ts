import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface AccountDeletionReason {
  id: string;
  nome: string;
}

export interface AccountDeletionRequest {
  id: string;
  protocolo: string;
  status: string;
  createdAt: string;
}

// "Excluir Conta" — app passageiro. Espelha 1:1
// mobile/src/modules/driver/account/services/accountDeletion.service.ts,
// mesmo motor de LGPD no backend (backend/src/lgpd/account-deletion-passenger.controller.ts).
export const accountDeletionService = {
  async listReasons(): Promise<AccountDeletionReason[]> {
    const { data } = await api.get(Endpoints.PASSENGER_ACCOUNT_DELETION_REASONS);
    return data.data ?? [];
  },

  async create(reasonId: string, comments?: string): Promise<AccountDeletionRequest> {
    const { data } = await api.post(Endpoints.PASSENGER_ACCOUNT_DELETION_CREATE, { reasonId, comments });
    return data.data;
  },

  // Verificação operacional equivalente ao rideAcceptedService.getAtual() do
  // motorista — passageiro não tem uma rota dedicada de "corrida atual"
  // (aceita-atual é exclusiva de DRIVER), então checa via GET /corridas/minhas
  // filtrando por EM_ANDAMENTO (limit=1, só interessa saber se existe).
  async temCorridaEmAndamento(): Promise<boolean> {
    const { data } = await api.get(Endpoints.CORRIDA_MINHAS, { params: { status: 'EM_ANDAMENTO', limit: 1 } });
    return (data?.meta?.total ?? 0) > 0;
  },
};
