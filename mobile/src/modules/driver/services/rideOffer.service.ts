import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RideOfferDto } from '../types/rideOffer.types';
import { driverLocationService } from './driverLocation.service';

export const rideOfferService = {
  // null = sem oferta pendente agora (estado normal, não erro).
  async fetchPending(): Promise<RideOfferDto | null> {
    const { data } = await api.get(Endpoints.CORRIDAS_OFERTA_PENDENTE);
    return data.data;
  },

  async aceitar(offer: Pick<RideOfferDto, 'corridaId' | 'motoristaId' | 'veiculoId'>): Promise<void> {
    // Card 02 — posição real do motorista no momento do aceite, best-effort:
    // nunca atrasa/bloqueia o aceite por causa de permissão de localização.
    const coords = await driverLocationService.getCurrentPositionSafe();
    await api.patch(Endpoints.CORRIDA_ACEITAR(offer.corridaId), {
      motoristaId: offer.motoristaId,
      veiculoId: offer.veiculoId,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
    });
  },

  async recusar(corridaId: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_RECUSAR(corridaId));
  },
};
