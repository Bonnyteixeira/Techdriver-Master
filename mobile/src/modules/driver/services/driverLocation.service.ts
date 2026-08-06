import * as Location from 'expo-location';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// Card 02 — Corrida Aceita. Primeira vez que o app lê/envia GPS real (antes
// disso, HomeMap.tsx rodava com região mockada — ver comentário no próprio
// arquivo). Só foreground: pede permissão só quando o app está aberto e em
// uso, nunca localização em segundo plano (fora de escopo desta etapa).

export interface DriverCoords {
  latitude: number;
  longitude: number;
  speed: number | null;
  heading: number | null;
}

async function ensurePermission(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.status === Location.PermissionStatus.GRANTED) return true;
  const requested = await Location.requestForegroundPermissionsAsync();
  return requested.status === Location.PermissionStatus.GRANTED;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

export const driverLocationService = {
  // Posição única, best-effort — usada no momento do aceite (PATCH
  // /corridas/:id/aceitar). NUNCA pede permissão aqui (isso cabe a
  // useDriverLocationTracking, já rodando na tela seguinte) — só usa se já
  // estiver concedida — e tem timeout duro, porque `getCurrentPositionAsync`
  // pode ficar pendurado indefinidamente em emulador/dispositivo sem fix de
  // GPS disponível. Sem isso, um aceite ficava esperando o GPS pra sempre e
  // o app parecia travado depois de arrastar pra aceitar.
  async getCurrentPositionSafe(): Promise<DriverCoords | null> {
    try {
      const current = await withTimeout(Location.getForegroundPermissionsAsync(), 1500);
      if (current.status !== Location.PermissionStatus.GRANTED) return null;
      const pos = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 2500);
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        speed: pos.coords.speed ?? null,
        heading: pos.coords.heading ?? null,
      };
    } catch {
      return null;
    }
  },

  async requestPermission(): Promise<boolean> {
    try {
      return await ensurePermission();
    } catch {
      return false;
    }
  },

  // POST /tracking/location — rota real já existente, sem nenhum consumidor
  // até este card. `driverId` = Motorista.id (não userId — mesmo campo usado
  // em TrackingService.getDriverPositions/getDriversOnline).
  async reportarPosicao(params: {
    driverId: string; tenantId: string; rideId?: string; coords: DriverCoords;
  }): Promise<void> {
    await api.post(Endpoints.TRACKING_LOCATION, {
      driverId: params.driverId,
      tenantId: params.tenantId,
      rideId: params.rideId,
      latitude: params.coords.latitude,
      longitude: params.coords.longitude,
      speed: params.coords.speed ?? undefined,
      heading: params.coords.heading ?? undefined,
      recordedAt: new Date().toISOString(),
    });
  },

  // Estado 03 (Deslocamento até embarque) exige atualização mínima de 1s —
  // usado durante toda a corrida aceita (embarque e trajeto), não só a
  // caminho; 5m de distanceInterval evita spam parado no farol/trânsito.
  watchPosition(onUpdate: (coords: DriverCoords) => void): Promise<Location.LocationSubscription> {
    return Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 5 },
      (pos) => onUpdate({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        speed: pos.coords.speed ?? null,
        heading: pos.coords.heading ?? null,
      }),
    );
  },
};
