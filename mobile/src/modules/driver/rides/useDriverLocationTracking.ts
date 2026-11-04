import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { driverLocationService, DriverCoords } from '../services/driverLocation.service';
import { TAREFA_GPS_MOTORISTA } from '../services/gpsSegundoPlano';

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
      // P0-17 — com a tarefa de segundo plano ligada, ELA envia os pings (o
      // servidor resolve a corrida); aqui só a posição local da tela, sem
      // duplicar a trilha.
      const emSegundoPlano = await Location.hasStartedLocationUpdatesAsync(TAREFA_GPS_MOTORISTA).catch(() => false);
      if (cancelled) return;

      subscription = await driverLocationService.watchPosition((coords) => {
        onPositionRef.current?.(coords);
        if (!emSegundoPlano) void driverLocationService.reportarPosicao({ driverId, tenantId, rideId: rideId ?? undefined, coords }).catch(() => {});
      });
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [ativo, driverId, tenantId, rideId]);
}
