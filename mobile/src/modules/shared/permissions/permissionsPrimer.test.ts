// TELA-06 / COMP-F0-03 — explicação antes do diálogo de permissão do sistema.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-location', () => ({ getForegroundPermissionsAsync: jest.fn(), requestForegroundPermissionsAsync: jest.fn() }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { marcarPrimerVisto, precisaMostrarPrimer, solicitarPermissoes } from './permissionsPrimer';

const loc = Location as unknown as Record<string, jest.Mock>;
const notif = Notifications as unknown as Record<string, jest.Mock>;

describe('TELA-06 — PERMISSIONS_PRIMER', () => {
  beforeEach(async () => { await AsyncStorage.clear(); jest.clearAllMocks(); });

  it('aparece na primeira vez quando falta alguma permissão', async () => {
    loc.getForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    notif.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
    await expect(precisaMostrarPrimer('driver')).resolves.toBe(true);
  });

  it('não aparece se as duas já estão concedidas', async () => {
    loc.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    notif.getPermissionsAsync.mockResolvedValue({ status: 'granted' });
    await expect(precisaMostrarPrimer('passenger')).resolves.toBe(false);
  });

  it('depois de visto não aparece de novo (por perfil)', async () => {
    loc.getForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    notif.getPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await marcarPrimerVisto('driver');
    await expect(precisaMostrarPrimer('driver')).resolves.toBe(false);
    await expect(precisaMostrarPrimer('passenger')).resolves.toBe(true);
  });

  it('só pede ao sistema quando o usuário confirma — localização e depois notificações', async () => {
    loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    notif.requestPermissionsAsync.mockResolvedValue({ status: 'denied' });
    await expect(solicitarPermissoes()).resolves.toEqual({ localizacao: true, notificacoes: false });
    expect(loc.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(notif.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });
});
