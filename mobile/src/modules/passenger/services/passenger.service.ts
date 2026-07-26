import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RideCategory, Ride } from '@types-app/ride';

export const passengerService = {
  async getRideCategories(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ): Promise<RideCategory[]> {
    const { data } = await api.get('/rides/categories', {
      params: { originLat, originLng, destLat, destLng },
    });
    return data.data;
  },

  async requestRide(payload: {
    originAddress: string;
    originLat: number;
    originLng: number;
    destAddress: string;
    destLat: number;
    destLng: number;
    categoryId: string;
    paymentMethod: string;
    paymentMethodId?: string;
  }): Promise<Ride> {
    const { data } = await api.post(Endpoints.RIDE_REQUEST, payload);
    return data.data;
  },

  async cancelRide(rideId: string): Promise<void> {
    await api.post(Endpoints.RIDE_CANCEL(rideId));
  },

  async getRideHistory(): Promise<Ride[]> {
    const { data } = await api.get(Endpoints.RIDES);
    return data.data.items;
  },

  async getCancellationFee(rideId: string): Promise<number | null> {
    const { data } = await api.get(Endpoints.RIDE_CANCELLATION_FEE(rideId));
    return data.data.cancellationFeeBrl ?? null;
  },

  async rateRide(rideId: string, rating: number, comment?: string): Promise<void> {
    await api.post(Endpoints.RIDE_RATE(rideId), { rating, comment });
  },

  async getProfile() {
    const { data } = await api.get('/passenger/profile');
    return data.data;
  },

  async updateProfile(payload: Record<string, unknown>) {
    const { data } = await api.put('/passenger/profile', payload);
    return data.data;
  },

  async deleteAccount(): Promise<void> {
    await api.delete('/passenger/account');
  },
};
