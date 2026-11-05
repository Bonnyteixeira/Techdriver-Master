jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn() } }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@core/api/axios';
import { escolherLembrete, lembreteDaAbertura, __resetSessaoLembrete, AvaliacaoPendente } from './pendingRatings';

const p = (rideId: string): AvaliacaoPendente => ({
  rideId, alvo: 'DRIVER', nome: 'Carlos', origemEndereco: 'A', destinoEndereco: 'B', valorTotal: 10,
  finalizadoAt: '2026-11-01T12:00:00Z', prazoAte: '2026-11-08T12:00:00Z',
});

describe('RN-076 / D7 — lembrete de avaliação pendente', () => {
  beforeEach(async () => {
    __resetSessaoLembrete();
    await AsyncStorage.clear();
    (api.get as jest.Mock).mockReset();
  });

  it('escolhe a primeira pendente ainda não lembrada', () => {
    expect(escolherLembrete([p('r1'), p('r2')], ['r1'])?.rideId).toBe('r2');
    expect(escolherLembrete([p('r1')], ['r1'])).toBeNull();
  });

  it('lembra uma vez por corrida e uma vez por abertura do app', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: [p('r1')] } });
    expect((await lembreteDaAbertura())?.rideId).toBe('r1');
    expect(api.get).toHaveBeenCalledWith('/ratings/pendentes');
    // mesma sessão: não pergunta de novo
    expect(await lembreteDaAbertura()).toBeNull();
    // próxima abertura: r1 já foi lembrada, não insiste
    __resetSessaoLembrete();
    expect(await lembreteDaAbertura()).toBeNull();
  });

  it('falha de rede não quebra a Home', async () => {
    (api.get as jest.Mock).mockRejectedValue(new Error('offline'));
    await expect(lembreteDaAbertura()).resolves.toBeNull();
  });
});
