import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// "Avaliar viagem" — POST /ratings (backend/src/ratings). fromUserId/
// toUserId/tenantId nunca são enviados daqui: o backend os resolve do JWT +
// dos participantes reais da corrida (ver RatingsService.create — P7
// hardening), então o cliente só manda o que ele realmente decide.
export const ratingsService = {
  async avaliarMotorista(rideId: string, score: number, comment?: string): Promise<void> {
    await api.post(Endpoints.RATINGS, { rideId, target: 'DRIVER', score, comment });
  },

  async jaAvaliei(rideId: string): Promise<boolean> {
    const { data } = await api.get(Endpoints.RATINGS, { params: { rideId, target: 'DRIVER', limit: 1 } });
    return Array.isArray(data?.data) && data.data.length > 0;
  },
};
