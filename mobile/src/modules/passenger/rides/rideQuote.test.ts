import { precisaNovaCotacao, erroDeCotacao, precoMudou, resumoDaCotacao, MARGEM_VALIDADE_MS } from './rideQuote';
import { RideEstimateDto } from '../types/rideRequest.types';

const agora = Date.parse('2026-11-02T12:00:00Z');
const cot = (over: Partial<RideEstimateDto> = {}): RideEstimateDto => ({
  distanciaKm: 4, tempoMin: 9, categoria: null, servicosSolicitados: [], tarifaBase: 18, totalServicos: 0,
  taxasAdicionais: 0, acrescimoPercentual: 0, total: 20,
  quoteId: 'q-1', expiraEm: new Date(agora + 120_000).toISOString(), ...over,
});

describe('P0-12 / RN-041 — cotação travada no app', () => {
  it('cotação válida, sem cupom, serve para confirmar', () => {
    expect(precisaNovaCotacao(cot(), undefined, undefined, agora)).toBe(false);
  });

  it('sem quoteId (estimativa antiga) precisa de cotação nova', () => {
    expect(precisaNovaCotacao(cot({ quoteId: undefined }), undefined, undefined, agora)).toBe(true);
    expect(precisaNovaCotacao(null, undefined, undefined, agora)).toBe(true);
  });

  it('vencida ou vencendo dentro da margem precisa de cotação nova', () => {
    expect(precisaNovaCotacao(cot({ expiraEm: new Date(agora + MARGEM_VALIDADE_MS - 1).toISOString() }), undefined, undefined, agora)).toBe(true);
  });

  it('cupom diferente do cotado precisa de cotação nova (case-insensitive)', () => {
    expect(precisaNovaCotacao(cot(), undefined, 'PROMO', agora)).toBe(true);
    expect(precisaNovaCotacao(cot(), 'promo', 'PROMO ', agora)).toBe(false);
  });

  it('reconhece as recusas de cotação do backend pelo code', () => {
    expect(erroDeCotacao({ response: { data: { code: 'COTACAO_EXPIRADA' } } })).toBe(true);
    expect(erroDeCotacao({ response: { data: { code: 'COTACAO_JA_USADA' } } })).toBe(true);
    expect(erroDeCotacao({ response: { data: { code: 'PAGAMENTO_RECUSADO' } } })).toBe(false);
    expect(erroDeCotacao(new Error('rede'))).toBe(false);
  });

  it('preço mudou só quando os centavos mudam', () => {
    expect(precoMudou(cot({ total: 20 }), cot({ total: 20.001 }))).toBe(false);
    expect(precoMudou(cot({ total: 20 }), cot({ total: 21.5 }))).toBe(true);
    expect(precoMudou(null, cot())).toBe(true);
  });
});

describe('F3-01 — total com cupom vem do servidor', () => {
  it('total exibido é o da cotação (já com desconto), nunca total − desconto calculado no app', () => {
    // servidor: tarifa 25, cupom 5 → total 20. O app antigo fazia 20 − 5 = 15.
    const r = resumoDaCotacao(cot({ tarifaBase: 25, total: 20, descontoCupom: 5, cupomMensagem: 'Cupom aplicado' }));
    expect(r.total).toBe(20);
    expect(r.desconto).toBe(5);
  });

  it('cupom recusado pelo servidor: desconto 0, total cheio e a mensagem do servidor', () => {
    const r = resumoDaCotacao(cot({ total: 20, descontoCupom: 0, cupomMensagem: 'Cupom expirado' }));
    expect(r).toEqual(expect.objectContaining({ desconto: 0, total: 20, cupomMensagem: 'Cupom expirado' }));
  });

  it('sem cotação: zeros (a tela mostra carregando/erro)', () => {
    expect(resumoDaCotacao(null)).toEqual({ tarifaBase: 0, totalServicos: 0, desconto: 0, total: 0, cupomMensagem: null });
  });
});
