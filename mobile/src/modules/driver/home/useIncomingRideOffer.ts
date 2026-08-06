import { useEffect, useRef } from 'react';
import { useAppStore } from '@store/app.store';
import { useDriverStore } from '../store/driver.store';
import { rideOfferService } from '../services/rideOffer.service';

const POLL_INTERVAL_MS = 5000;

// Split 2 — Card de Oferta de Corrida. Sem WebSocket/push em tempo real
// ligado no app ainda (ver backend/src/dispatch — mesma honestidade: "não
// existe app mobile mandando ping real" já documentada lá), então a
// descoberta de uma nova oferta é por polling curto, só enquanto o
// motorista está Online. Pausa enquanto já existe uma oferta em tela — sem
// sentido buscar de novo enquanto o motorista está decidindo essa.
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

    void poll();
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isOnline, incomingRide, setIncomingRide]);
}
