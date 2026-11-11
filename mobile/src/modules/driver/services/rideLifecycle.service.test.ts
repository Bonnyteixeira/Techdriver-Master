jest.mock('@core/api/axios', () => ({ api: { patch: jest.fn(), get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import {
  rideLifecycleService, montarPayloadFinalizar, precisaConfirmarDinheiro, trocoPrevisto, lerValorDigitado, CorridaRaw,
  finalizarJaConcluido, rotuloModelo, corridaDoResumo, ResumoMotorista,
} from './rideLifecycle.service';

describe('TELA-32 / F6-01 — resumo reabrível e 409 do retry como sucesso', () => {
  beforeEach(() => jest.clearAllMocks());
  const resumo: ResumoMotorista = {
    corridaId: 'c1', finalizadoAt: null,
    itens: [{ codigo: 'TARIFA_BASE', descricao: 'Tarifa', valor: 40 }, { codigo: 'PEDAGIOS', descricao: 'Pedágios', valor: 5 }, { codigo: 'DESCONTO_CUPOM', descricao: 'Cupom', valor: -3 }],
    total: 42, cupom: { codigo: 'X', desconto: 3, absorvidoPor: 'FRANQUIA' },
    comissao: { valor: 8.4, percentual: 20, modelo: 'COMMISSION' }, ganhoMotorista: 33.6,
    pagamento: { metodo: 'PIX', dinheiro: null },
    trajeto: { distanciaKm: 6, duracaoMinutos: 18, fonteDistancia: 'TRILHA_GPS', criterioValorFinal: 'COTACAO', valorCotado: 42 },
  };

  it('409 CORRIDA_JA_FINALIZADA (ou mensagem "já finalizada") é sucesso; outros erros não', () => {
    expect(finalizarJaConcluido({ response: { status: 409, data: { code: 'CORRIDA_JA_FINALIZADA' } } })).toBe(true);
    expect(finalizarJaConcluido({ response: { status: 409, data: { message: 'outra requisição já a finalizou' } } })).toBe(true);
    expect(finalizarJaConcluido({ response: { status: 409, data: { code: 'OUTRO' } } })).toBe(false);
    expect(finalizarJaConcluido({ response: { status: 400, data: { code: 'CORRIDA_JA_FINALIZADA' } } })).toBe(false);
    expect(finalizarJaConcluido(new Error('rede'))).toBe(false);
  });

  it('GET /corridas/:id/resumo-motorista; as linhas do servidor somam o total', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: resumo } });
    const r = await rideLifecycleService.resumoMotorista('c1');
    expect(api.get).toHaveBeenCalledWith('/corridas/c1/resumo-motorista');
    expect(r.itens.reduce((a, i) => a + i.valor, 0)).toBe(r.total);
    expect(+(r.total - r.comissao.valor).toFixed(2)).toBe(r.ganhoMotorista);
  });

  it('rótulo do modelo com % e motivo quando o plano não estava em dia', () => {
    expect(rotuloModelo({ valor: 8.4, percentual: 20, modelo: 'COMMISSION' })).toBe('Comissão 20%');
    expect(rotuloModelo({ valor: 0, percentual: 0, modelo: 'DAILY_FEE' })).toBe('Diária 0%');
    expect(rotuloModelo({ valor: 20, percentual: 20, modelo: 'DEFAULT:DIARIA_NAO_PAGA' })).toBe('Regra da franquia 20% (diária não paga)');
  });

  it('corridaDoResumo reconstrói a corrida para o recibo depois do 409 (valores do servidor)', () => {
    const c = corridaDoResumo(resumo, { origemEndereco: 'A', destinoEndereco: 'B' });
    expect(c).toMatchObject({ id: 'c1', status: 'FINALIZADA', valorTotal: 42, valorMotorista: 33.6, comissaoPlataforma: 8.4, pedagios: 5, pagamentoMetodo: 'PIX' });
  });
});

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
