jest.mock('@core/api/axios', () => ({ api: { patch: jest.fn(), get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import {
  rideLifecycleService, montarPayloadFinalizar, precisaConfirmarDinheiro, trocoPrevisto, lerValorDigitado, CorridaRaw,
} from './rideLifecycle.service';

describe('RN-064 / TELA-31 — recebimento em dinheiro', () => {
  beforeEach(() => jest.clearAllMocks());
  const corrida = (over: Partial<CorridaRaw> = {}) => ({ id: 'c1', status: 'FINALIZADA', pagamentoMetodo: 'DINHEIRO', dinheiroStatus: 'PENDENTE', valorTotal: 47.5, ...over } as CorridaRaw);

  it('só corrida em dinheiro com recebimento PENDENTE abre a tela de recebimento', () => {
    expect(precisaConfirmarDinheiro(corrida())).toBe(true);
    expect(precisaConfirmarDinheiro(corrida({ dinheiroStatus: 'RECEBIDO' }))).toBe(false);
    expect(precisaConfirmarDinheiro(corrida({ pagamentoMetodo: 'PIX', dinheiroStatus: null }))).toBe(false);
    expect(precisaConfirmarDinheiro(null)).toBe(false);
  });

  it('troco previsto (só exibição): vazio = valor exato; menor que o total = null', () => {
    expect(trocoPrevisto(47.5, null)).toBe(0);
    expect(trocoPrevisto(47.5, 50)).toBe(2.5);
    expect(trocoPrevisto(47.5, 40)).toBeNull();
    expect(lerValorDigitado('50,00')).toBe(50);
    expect(lerValorDigitado('')).toBeNull();
    expect(lerValorDigitado('abc')).toBeNaN();
  });

  it('PATCH /corridas/:id/dinheiro com "recebi" ou "não pagou"', async () => {
    (api.patch as jest.Mock).mockResolvedValue({ data: { data: corrida({ dinheiroStatus: 'NAO_PAGO' }) } });
    const r = await rideLifecycleService.confirmarDinheiro('c1', { recebido: false });
    expect(api.patch).toHaveBeenCalledWith('/corridas/c1/dinheiro', { recebido: false });
    expect(r.dinheiroStatus).toBe('NAO_PAGO');
  });
});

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
