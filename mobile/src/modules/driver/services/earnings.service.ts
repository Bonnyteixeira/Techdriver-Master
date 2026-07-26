import { api } from '@core/api/axios';

export const earningsService = {
  getSummary: () => api.get('/driver/earnings/summary'),
  getHistory: (period?: string) => api.get('/driver/earnings/history', { params: { period } }),
  requestWithdraw: (amount: number) => api.post('/driver/earnings/withdraw', { amount }),
};
