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

// "Excluir Conta" — self-service sobre o motor de LGPD já existente no
// backend (lgpd_requests, requestType=EXCLUSAO). Ver
// backend/src/lgpd/account-deletion-driver.controller.ts.
export const accountDeletionService = {
  async listReasons(): Promise<AccountDeletionReason[]> {
    const { data } = await api.get(Endpoints.ACCOUNT_DELETION_REASONS);
    return data.data ?? [];
  },

  async create(reasonId: string, comments?: string): Promise<AccountDeletionRequest> {
    const { data } = await api.post(Endpoints.ACCOUNT_DELETION_CREATE, { reasonId, comments });
    return data.data;
  },
};
