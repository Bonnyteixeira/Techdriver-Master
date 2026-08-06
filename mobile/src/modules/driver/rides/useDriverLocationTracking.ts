import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { driverLocationService, DriverCoords } from '../services/driverLocation.service';

// Card 02 — Corrida Aceita. Liga o GPS real só enquanto existe uma corrida
// aceita ativa (mesmo espírito de useIncomingRideOffer: falha isolada nunca
// derruba a tela — permissão negada só significa que a detecção de chegada
// não roda, o resto do card continua funcional).
export function useDriverLocationTracking(params: {
  ativo: boolean;
  driverId: string | null;
  tenantId: string | null;
  rideId: string | null;
  onPosition?: (coords: DriverCoords) => void;
}) {
  const { ativo, driverId, tenantId, rideId, onPosition } = params;
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;

  useEffect(() => {
    if (!ativo || !driverId || !tenantId) return undefined;

    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    (async () => {
      const granted = await driverLocationService.requestPermission();
      if (!granted || cancelled) return;

      subscription = await driverLocationService.watchPosition((coords) => {
        onPositionRef.current?.(coords);
        void driverLocationService.reportarPosicao({ driverId, tenantId, rideId: rideId ?? undefined, coords }).catch(() => {});
      });
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [ativo, driverId, tenantId, rideId]);
}
