import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface AppLanguage {
  id: string;
  codigo: string;
  nome: string;
  bandeira: string;
  ordem: number;
  padrao: boolean;
}

export const languageService = {
  async listActive(): Promise<AppLanguage[]> {
    const { data } = await api.get(Endpoints.LANGUAGES_ACTIVE);
    return data.data ?? [];
  },

  async updateMyLanguage(language: string): Promise<void> {
    await api.patch(Endpoints.USER_LANGUAGE, { language });
  },
};
