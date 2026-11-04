jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-location', () => ({
  PermissionStatus: { GRANTED: 'granted' }, Accuracy: { High: 5 }, ActivityType: { AutomotiveNavigation: 2 },
  requestForegroundPermissionsAsync: jest.fn(), requestBackgroundPermissionsAsync: jest.fn(),
  hasStartedLocationUpdatesAsync: jest.fn(), startLocationUpdatesAsync: jest.fn(), stopLocationUpdatesAsync: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: jest.fn(), cancelScheduledNotificationAsync: jest.fn(),
  AndroidNotificationPriority: { MAX: 'max' }, SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));
jest.mock('@core/api/axios', () => ({ api: { post: jest.fn(), get: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { api } from '@core/api/axios';
import { TAREFA_GPS_MOTORISTA, gpsSegundoPlano, precisaAlertarOferta, prepararPings } from './gpsSegundoPlano';

const loc = (t: number, over: Record<string, unknown> = {}) => ({
  timestamp: t, coords: { latitude: -21.1, longitude: -48.9, accuracy: 8, speed: 9, heading: 180, altitude: 0, altitudeAccuracy: 0, ...over },
});

describe('P0-17 — GPS e oferta em segundo plano', () => {
  it('a tarefa é registrada no carregamento do módulo (antes: só watchPosition com a tela aberta)', () => {
    expect(TaskManager.defineTask).toHaveBeenCalledWith(TAREFA_GPS_MOTORISTA, expect.any(Function));
  });

  it('prepara os pings na ordem do GPS, com a hora do fix e sem fix ruim', () => {
    const pings = prepararPings([loc(2000), loc(1000), loc(3000, { accuracy: 500 }), loc(4000, { latitude: Number.NaN }), loc(5000, { speed: -1, heading: -1 })] as any);
    expect(pings.map((p) => p.recordedAt)).toEqual([new Date(1000).toISOString(), new Date(2000).toISOString(), new Date(5000).toISOString()]);
    expect(pings[2].speed).toBeUndefined();
    expect(pings[2].heading).toBeUndefined();
  });

  it('a tarefa envia cada ping sem rideId (o servidor resolve a corrida) e não para no primeiro erro', async () => {
    const handler = (TaskManager.defineTask as jest.Mock).mock.calls[0][1];
    (api.post as jest.Mock).mockRejectedValueOnce(new Error('rede')).mockResolvedValue({});
    (api.get as jest.Mock).mockResolvedValue({ data: { data: null } });
    await handler({ data: { locations: [loc(1000), loc(2000)] }, error: null });
    expect(api.post).toHaveBeenCalledTimes(2);
    expect((api.post as jest.Mock).mock.calls[0][1]).not.toHaveProperty('rideId');
  });

  it('só alerta oferta nova e ainda válida', () => {
    const agora = Date.parse('2026-11-02T10:00:00Z');
    expect(precisaAlertarOferta({ corridaId: 'c1', expiresAt: '2026-11-02T10:00:20Z' }, null, agora)).toBe(true);
    expect(precisaAlertarOferta({ corridaId: 'c1', expiresAt: '2026-11-02T10:00:20Z' }, 'c1', agora)).toBe(false);
    expect(precisaAlertarOferta({ corridaId: 'c2', expiresAt: '2026-11-02T09:59:00Z' }, null, agora)).toBe(false);
    expect(precisaAlertarOferta(null, null, agora)).toBe(false);
  });

  it('online sem permissão "sempre" não liga a tarefa; com permissão liga com foreground service', async () => {
    (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValue({ status: 'granted' });
    (Location.requestBackgroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });
    expect(await gpsSegundoPlano.iniciar()).toBe(false);
    (Location.requestBackgroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted' });
    (Location.hasStartedLocationUpdatesAsync as jest.Mock).mockResolvedValueOnce(false);
    expect(await gpsSegundoPlano.iniciar()).toBe(true);
    const opcoes = (Location.startLocationUpdatesAsync as jest.Mock).mock.calls[0][1];
    expect(opcoes.foregroundService.notificationTitle).toMatch(/online/);
  });

  it('offline para a tarefa (RN-072)', async () => {
    (Location.hasStartedLocationUpdatesAsync as jest.Mock).mockResolvedValueOnce(true);
    (Location.stopLocationUpdatesAsync as jest.Mock).mockResolvedValueOnce(undefined);
    await gpsSegundoPlano.parar();
    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledWith(TAREFA_GPS_MOTORISTA);
  });
});
