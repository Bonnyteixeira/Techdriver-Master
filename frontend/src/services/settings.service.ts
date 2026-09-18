import api from './api';

export const settingsService = {
  async getAll(): Promise<Record<string, string>> {
    const { data } = await api.get('/settings');
    return data.data ?? {};
  },

  async update(updates: Record<string, string>): Promise<Record<string, string>> {
    const { data } = await api.put('/settings', updates);
    return data.data ?? {};
  },

  // Achado real de concorrência (Auditoria Enterprise Platinum): criar/testar/
  // remover uma integração de IA não pode mais ser um GET+PUT da lista
  // inteira feito aqui no cliente (2 cadastros concorrentes podiam apagar um
  // ao outro) — o backend agora recebe só o item que mudou e faz a
  // leitura+mutação+escrita atomicamente (SettingsService.mutateJsonList).
  async createIaIntegration(payload: { nome: string; fornecedor: string; apiKey: string; modelo: string }) {
    const { data } = await api.post('/settings/ia-integrations', payload);
    return data.data;
  },
  async testarIaIntegration(id: string) {
    const { data } = await api.post(`/settings/ia-integrations/${id}/testar`);
    return data.data;
  },
  async removeIaIntegration(id: string): Promise<void> {
    await api.delete(`/settings/ia-integrations/${id}`);
  },
};
