import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RideCategory, Ride } from '@types-app/ride';

export interface PassengerMeDto {
  id: string;
  tenantId: string;
  name: string;
  profilePhotoUrl: string | null;
}

export const passengerService = {
  // Perfil mínimo do passageiro logado (GET /passengers/me,
  // backend/src/passageiros/passenger-profile.controller.ts) — é de onde vem
  // a foto do autocadastro (selfie); o User do AuthContext não guarda
  // imagem nenhuma. Mesmo padrão de motoristaService.getMe().
  async getMe(): Promise<PassengerMeDto> {
    const { data } = await api.get(Endpoints.PASSENGER_PROFILE);
    return data.data;
  },

  // Geocodifica a cidade da franquia (Endpoints.TRACKING_GEOCODE, mesmo
  // endpoint que driver/home/homeIntelligence.service.ts já usa) — pra
  // Home abrir centralizada na área operacional real em vez de coordenadas
  // genéricas, antes mesmo do primeiro fix de GPS.
  async geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
    try {
      const { data } = await api.get(Endpoints.TRACKING_GEOCODE, { params: { address } });
      const r = data?.data;
      return r ? { lat: r.lat, lng: r.lng } : null;
    } catch {
      return null;
    }
  },

  // Carrinhos de motoristas online próximos (decorativo, mapa da Home) —
  // nunca inclui nome/telefone/placa, só id técnico (pra animação suave
  // entre atualizações) + posição + distância.
  async getNearbyDrivers(lat: number, lng: number): Promise<{ id: string; lat: number; lng: number; distanciaKm: number }[]> {
    const { data } = await api.get(Endpoints.PASSENGER_NEARBY_DRIVERS, { params: { lat, lng } });
    return data.data;
  },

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
