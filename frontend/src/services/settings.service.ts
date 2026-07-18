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
};
