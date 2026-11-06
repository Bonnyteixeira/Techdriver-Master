import { montarResumoMotorista } from './resumo-motorista';
import { Corrida, PagamentoMetodo } from '../entities/corrida.entity';

// TELA-32 / F6-07 — antes a tela somava a estimativa do aceite com valores do
// fechamento: as linhas não fechavam com o total e não havia cupom nem o %.
const corrida = (over: Partial<Corrida> = {}) => ({
  id: 'c1', finalizadoAt: new Date(), tarifaBase: 40, tarifaDinamicaMultiplicador: 1.2, tarifaDinamicaValorFixo: 0,
  pedagios: 5.5, taxaEspera: 2, descontoCupom: 6, cupomCodigo: 'PROMO', valorTotal: 61.5,
  comissaoPlataforma: 6.3, valorMotorista: 55.2, comissaoPercentual: 20, modeloCobranca: 'COMMISSION',
  pagamentoMetodo: PagamentoMetodo.PIX, distanciaKm: 8.2, duracaoMinutos: 21, fonteDistanciaFechamento: 'TRILHA_GPS',
  criterioValorFinal: 'COTACAO', valorCotado: 60, ...over,
} as Corrida);

describe('TELA-32 — resumo do motorista (montarResumoMotorista)', () => {
  it('linhas da composição somam o total; total − comissão = ganho; cupom e % do modelo presentes', () => {
    const r = montarResumoMotorista(corrida());
    const soma = Math.round(r.itens.reduce((a, i) => a + i.valor, 0) * 100) / 100;
    expect(soma).toBe(r.total);
    expect(r.total).toBe(61.5);
    expect(r.itens.map((i) => i.codigo)).toEqual(['TARIFA_BASE', 'DINAMICA', 'SERVICOS', 'PEDAGIOS', 'TAXA_ESPERA', 'DESCONTO_CUPOM']);
    expect(r.cupom).toEqual({ codigo: 'PROMO', desconto: 6, absorvidoPor: 'FRANQUIA' });
    expect(r.comissao).toEqual({ valor: 6.3, percentual: 20, modelo: 'COMMISSION' });
    expect(r.ganhoMotorista).toBe(55.2);
    expect(r.trajeto).toMatchObject({ fonteDistancia: 'TRILHA_GPS', criterioValorFinal: 'COTACAO' });
  });

  it('dinheiro recebido: total em mãos, troco e comissão devida à franquia', () => {
    const r = montarResumoMotorista(corrida({ pagamentoMetodo: PagamentoMetodo.DINHEIRO, dinheiroStatus: 'RECEBIDO', dinheiroValorRecebido: 70, dinheiroTroco: 8.5 }));
    expect(r.pagamento.dinheiro).toEqual({ status: 'RECEBIDO', recebidoEmMaos: 61.5, valorEntregue: 70, troco: 8.5, devidoAFranquia: 6.3 });
    expect(r.ganhoMotorista).toBe(55.2);
  });

  it('dinheiro não pago: nada em mãos, sem comissão devida e ganho zero', () => {
    const r = montarResumoMotorista(corrida({ pagamentoMetodo: PagamentoMetodo.DINHEIRO, dinheiroStatus: 'NAO_PAGO' }));
    expect(r.pagamento.dinheiro).toMatchObject({ recebidoEmMaos: 0, devidoAFranquia: 0 });
    expect(r.ganhoMotorista).toBe(0);
    expect(r.comissao.valor).toBe(0);
  });
});
