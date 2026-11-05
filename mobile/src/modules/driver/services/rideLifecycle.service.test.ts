jest.mock('@core/api/axios', () => ({ api: { patch: jest.fn(), get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import { rideLifecycleService, montarPayloadFinalizar } from './rideLifecycle.service';

describe('P0-10 / F6-03 — finalizar não manda a estimativa como trajeto real', () => {
  beforeEach(() => jest.clearAllMocks());

  it('payload só com o pedágio declarado (2 casas); nada de distância, duração ou taxa de espera', () => {
    expect(montarPayloadFinalizar(12.345)).toEqual({ pedagios: 12.35 });
    expect(montarPayloadFinalizar(0)).toEqual({});
    expect(montarPayloadFinalizar(NaN)).toEqual({});
    expect(montarPayloadFinalizar(undefined)).toEqual({});
  });

  it('PATCH /corridas/:id/finalizar leva exatamente o payload montado', async () => {
    (api.patch as jest.Mock).mockResolvedValue({ data: { data: { id: 'c1', status: 'FINALIZADA' } } });
    await rideLifecycleService.finalizar('c1', montarPayloadFinalizar(5));
    const [, corpo] = (api.patch as jest.Mock).mock.calls[0];
    expect(corpo).toEqual({ pedagios: 5 });
    expect(corpo).not.toHaveProperty('distanciaKm');
    expect(corpo).not.toHaveProperty('duracaoMinutos');
    expect(corpo).not.toHaveProperty('taxaEspera');
  });
});
