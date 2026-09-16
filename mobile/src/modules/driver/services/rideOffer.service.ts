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

  // `confirmarServicos` — Missão Enterprise Gold Final (achado M): só
  // enviado quando `offer.requerConfirmacaoServicos` for true (o motorista já
  // confirmou explicitamente na tela de oferta); sem isso, CorridasService
  // .aceitar() recusa com 400.
  async aceitar(offer: Pick<RideOfferDto, 'corridaId' | 'motoristaId' | 'veiculoId'>, confirmarServicos?: boolean): Promise<void> {
    // Card 02 — posição real do motorista no momento do aceite, best-effort:
    // nunca atrasa/bloqueia o aceite por causa de permissão de localização.
    const coords = await driverLocationService.getCurrentPositionSafe();
    await api.patch(Endpoints.CORRIDA_ACEITAR(offer.corridaId), {
      motoristaId: offer.motoristaId,
      veiculoId: offer.veiculoId,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      confirmarServicos,
    });
  },

  async recusar(corridaId: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_RECUSAR(corridaId));
  },
};
