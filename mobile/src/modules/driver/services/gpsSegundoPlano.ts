import { AppState } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { useDriverStore } from '../store/driver.store';
import { RECOMMENDED_FOR_RIDE_ID } from '../sounds/soundLibrary';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-17 / RN-072 — GPS do motorista e alerta de oferta em SEGUNDO PLANO.
//
//  Antes o GPS só existia com a tela da corrida aberta (watchPositionAsync):
//  bastava o motorista abrir o Waze/Maps para o passageiro perder o carro no
//  mapa, a trilha do trajeto (base do preço real, Etapa 6) ficar com buracos e
//  a oferta de corrida não tocar. Agora, enquanto o motorista está ONLINE, uma
//  tarefa do TaskManager com foreground service (Android, notificação fixa) /
//  UIBackgroundModes=location (iOS) envia cada fix para POST /tracking/location
//  — o servidor resolve a corrida ao vivo do motorista pelo JWT (o app não
//  precisa saber qual é). Ao ficar OFFLINE a tarefa para (RN-072).
//
//  A tarefa é registrada no topo do módulo (TaskManager exige definição antes
//  do registerRootComponent — importado em index.ts).
// ─────────────────────────────────────────────────────────────────────────────

export const TAREFA_GPS_MOTORISTA = 'techdriver-gps-motorista';

/** Intervalo mínimo entre consultas de oferta pendente em segundo plano. */
export const OFERTA_CONSULTA_MS = 8000;
/** Repetições do alerta de oferta (som em loop) enquanto o app não abre. */
export const OFERTA_REPETICOES = 5;
export const OFERTA_INTERVALO_REPETICAO_S = 5;

export interface PingGps {
  latitude: number;
  longitude: number;
  speed?: number;
  heading?: number;
  recordedAt: string;
}

/**
 * Converte o lote do sistema em pings para a API: ordem de captura, só fix
 * válido e com precisão útil, hora do GPS (não a do envio) em `recordedAt`.
 */
export function prepararPings(locs: Pick<Location.LocationObject, 'coords' | 'timestamp'>[], precisaoMaxM = 100): PingGps[] {
  return [...(locs ?? [])]
    .filter((l) => {
      const { latitude, longitude, accuracy } = l.coords ?? ({} as Location.LocationObjectCoords);
      return Number.isFinite(latitude) && Number.isFinite(longitude)
        && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
        && (accuracy == null || accuracy <= precisaoMaxM);
    })
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((l) => ({
      latitude: l.coords.latitude,
      longitude: l.coords.longitude,
      speed: l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed : undefined,
      heading: l.coords.heading != null && l.coords.heading >= 0 && l.coords.heading <= 360 ? l.coords.heading : undefined,
      recordedAt: new Date(l.timestamp).toISOString(),
    }));
}

/** Decide se a oferta encontrada em segundo plano precisa de alerta novo. */
export function precisaAlertarOferta(oferta: { corridaId: string; expiresAt?: string } | null, jaAlertada: string | null, agora = Date.now()): boolean {
  if (!oferta || oferta.corridaId === jaAlertada) return false;
  return !oferta.expiresAt || Date.parse(oferta.expiresAt) > agora;
}

let ultimaConsultaOferta = 0;
let ofertaAlertada: string | null = null;

async function alertarOfertaEmSegundoPlano(): Promise<void> {
  if (AppState.currentState === 'active') return; // em primeiro plano o overlay cuida
  if (Date.now() - ultimaConsultaOferta < OFERTA_CONSULTA_MS) return;
  ultimaConsultaOferta = Date.now();
  const { data } = await api.get(Endpoints.CORRIDAS_OFERTA_PENDENTE);
  const oferta = data?.data ?? null;
  if (!precisaAlertarOferta(oferta, ofertaAlertada)) return;
  ofertaAlertada = oferta.corridaId;
  // Som "em loop": o canal da Nova Corrida (MAX, som escolhido pelo motorista)
  // dispara de novo a cada N segundos com o mesmo identificador — some quando
  // o motorista abre o app (cancelarAlertasDeOferta) ou a oferta expira.
  const som = useDriverStore.getState().newRideSoundId || RECOMMENDED_FOR_RIDE_ID;
  const limite = oferta.expiresAt ? Date.parse(oferta.expiresAt) : Infinity;
  for (let i = 0; i < OFERTA_REPETICOES; i++) {
    const segundos = 1 + i * OFERTA_INTERVALO_REPETICAO_S;
    if (Date.now() + segundos * 1000 > limite) break;
    await Notifications.scheduleNotificationAsync({
      identifier: `oferta-${oferta.corridaId}-${i}`,
      content: {
        title: 'Nova Corrida Disponível',
        body: 'Toque para ver os detalhes e aceitar.',
        data: { type: 'RIDE_OFFER', rideId: oferta.corridaId },
        sound: som,
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: segundos, channelId: `ride_${som}` },
    });
  }
}

/** Ao abrir o app (ou aceitar/recusar), cala as repetições pendentes. */
export async function cancelarAlertasDeOferta(): Promise<void> {
  if (!ofertaAlertada) return;
  const id = ofertaAlertada;
  await Promise.all(Array.from({ length: OFERTA_REPETICOES }, (_, i) =>
    Notifications.cancelScheduledNotificationAsync(`oferta-${id}-${i}`).catch(() => {})));
}

TaskManager.defineTask(TAREFA_GPS_MOTORISTA, async ({ data, error }) => {
  if (error) return;
  const locs = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
  for (const ping of prepararPings(locs)) {
    // Um ping perdido não derruba os seguintes (sem rede: a próxima leva vai).
    await api.post(Endpoints.TRACKING_LOCATION, ping).catch(() => {});
  }
  await alertarOfertaEmSegundoPlano().catch(() => {});
});

export const gpsSegundoPlano = {
  /** Pede "sempre" (depois do "durante o uso") e liga a tarefa. false = sem permissão. */
  async iniciar(): Promise<boolean> {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== Location.PermissionStatus.GRANTED) return false;
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== Location.PermissionStatus.GRANTED) return false;
    if (await Location.hasStartedLocationUpdatesAsync(TAREFA_GPS_MOTORISTA)) return true;
    await Location.startLocationUpdatesAsync(TAREFA_GPS_MOTORISTA, {
      accuracy: Location.Accuracy.High,
      timeInterval: 4000,
      distanceInterval: 10,
      // Agrupa no máximo 15 s quando o sistema segura os fixes (economia de bateria).
      deferredUpdatesInterval: 15000,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.AutomotiveNavigation,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'TechDriver — você está online',
        notificationBody: 'Sua localização é enviada para receber corridas e acompanhar a viagem.',
        notificationColor: '#00D1B2',
        killServiceOnDestroy: false,
      },
    });
    return true;
  },

  async parar(): Promise<void> {
    if (await Location.hasStartedLocationUpdatesAsync(TAREFA_GPS_MOTORISTA).catch(() => false)) {
      await Location.stopLocationUpdatesAsync(TAREFA_GPS_MOTORISTA).catch(() => {});
    }
    await cancelarAlertasDeOferta().catch(() => {});
    ofertaAlertada = null;
  },
};
