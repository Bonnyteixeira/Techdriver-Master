import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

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
  // AN-53 — getRideCategories/requestRide/getRideHistory/rateRide (rotas
  // /rides/* que não existem no backend) removidos: sem nenhum chamador. O
  // fluxo real usa /corridas/* (rideRequest.service, history, ratings).
};
