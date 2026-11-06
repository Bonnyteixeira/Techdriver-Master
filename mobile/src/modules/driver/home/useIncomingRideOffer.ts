import { useEffect, useRef } from 'react';
import { useAppStore } from '@store/app.store';
import { getSocket, connectSocket } from '@core/api/socket';
import { useDriverStore } from '../store/driver.store';
import { rideOfferService } from '../services/rideOffer.service';
import { POLL_FALLBACK_MS, assinarOfertasEmTempoReal } from './ofertaTempoReal';

// Split 2 — Card de Oferta de Corrida, só enquanto o motorista está Online.
// COMP-F4-03 — a oferta chega em tempo real por WS (`ride.offer`, ver
// ofertaTempoReal.ts); o polling continua como rede de segurança (socket
// caído, evento perdido), mais espaçado. Pausa enquanto já existe uma oferta
// em tela — sem sentido buscar de novo enquanto o motorista está decidindo.
export function useIncomingRideOffer() {
  const isOnline = useAppStore((s) => s.isOnline);
  const incomingRide = useDriverStore((s) => s.incomingRideOffer);
  const setIncomingRide = useDriverStore((s) => s.setIncomingRideOffer);
  const pollingRef = useRef(false);

  useEffect(() => {
    if (!isOnline || incomingRide) return undefined;

    let active = true;
    const poll = async () => {
      if (pollingRef.current) return;
      pollingRef.current = true;
      try {
        const offer = await rideOfferService.fetchPending();
        if (active && offer) setIncomingRide(offer);
      } catch {
        // Falha de rede isolada não deve derrubar o polling — tenta de novo no próximo tick.
      } finally {
        pollingRef.current = false;
      }
    };

    connectSocket();
    const pararWs = assinarOfertasEmTempoReal(getSocket(), () => { void poll(); });
    void poll();
    const interval = setInterval(poll, POLL_FALLBACK_MS);
    return () => {
      active = false;
      pararWs();
      clearInterval(interval);
    };
  }, [isOnline, incomingRide, setIncomingRide]);
}
