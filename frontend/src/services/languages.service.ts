import api from './api';

export interface AppLanguage {
  id: string;
  codigo: string;
  nome: string;
  bandeira: string;
  ativo: boolean;
  ordem: number;
  padrao: boolean;
  createdAt: string;
  updatedAt: string;
}

export const languagesService = {
  async listAll(): Promise<AppLanguage[]> {
    const { data } = await api.get('/languages');
    return data.data ?? [];
  },
  async create(payload: { codigo: string; nome: string; bandeira: string; ordem?: number }): Promise<AppLanguage> {
    const { data } = await api.post('/languages', payload);
    return data.data;
  },
  async update(id: string, payload: Partial<Pick<AppLanguage, 'nome' | 'bandeira' | 'ativo' | 'ordem' | 'padrao'>>): Promise<AppLanguage> {
    const { data } = await api.patch(`/languages/${id}`, payload);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/languages/${id}`);
  },
};
