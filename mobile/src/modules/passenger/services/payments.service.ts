import { api } from '@core/api/axios';

export const paymentsService = {
  getPaymentMethods: () => api.get('/passenger/payments'),
  addPaymentMethod: (data: Record<string, unknown>) => api.post('/passenger/payments', data),
  removePaymentMethod: (id: string) => api.delete(`/passenger/payments/${id}`),
  getWalletBalance: () => api.get('/passenger/wallet'),
};
