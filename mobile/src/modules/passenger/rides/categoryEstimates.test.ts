import { estimativasPorCategoria, indisponiveisPorCategoria, etaPorCategoria, rotuloEta } from './categoryEstimates';
import { RideEstimateDto } from '../types/rideRequest.types';

const est = (total: number): RideEstimateDto => ({
  distanciaKm: 4, tempoMin: 9, categoria: null, servicosSolicitados: [], tarifaBase: total, totalServicos: 0,
  taxasAdicionais: 0, acrescimoPercentual: 0, total, quoteId: `q-${total}`,
});

describe('P2-08 — estimativa em lote da lista de categorias', () => {
  it('indexa a estimativa (com a própria cotação) pelo id da categoria', () => {
    const mapa = estimativasPorCategoria([
      { categoriaId: 'c1', estimativa: est(10), erro: null },
      { categoriaId: 'c2', estimativa: est(15), erro: null },
    ]);
    expect(mapa.c1.total).toBe(10);
    expect(mapa.c2.quoteId).toBe('q-15');
  });

  it('categoria recusada no lote não ganha preço', () => {
    const mapa = estimativasPorCategoria([
      { categoriaId: 'c1', estimativa: null, erro: { status: 409, code: 'GEOFENCE', mensagem: 'Não permitido' } },
    ]);
    expect(mapa).toEqual({});
  });
});

describe('F2-08 — erro de estimativa por categoria visível', () => {
  it('categoria recusada no lote leva o motivo do servidor para o card', () => {
    const mapa = indisponiveisPorCategoria([
      { categoriaId: 'c1', estimativa: est(10), erro: null },
      { categoriaId: 'c2', estimativa: null, erro: { status: 409, code: null, mensagem: 'Embarque não permitido nesta região' } },
      { categoriaId: 'c3', estimativa: null, erro: { status: 400, code: null, mensagem: '' } },
    ]);
    expect(mapa).toEqual({ c2: 'Embarque não permitido nesta região', c3: 'Indisponível para este trajeto' });
  });
});

describe('F2-07 — ETA de chegada do motorista por categoria', () => {
  it('o card mostra a chegada do motorista, não a duração da viagem; sem ninguém por perto diz isso', () => {
    const etas = etaPorCategoria([
      { categoriaId: 'c1', estimativa: est(10), erro: null, etaMotorista: { minutos: 4, distanciaKm: 1.6, fonte: 'ESTIMATIVA_LINHA_RETA' } },
      { categoriaId: 'c2', estimativa: est(12), erro: null, etaMotorista: null },
      { categoriaId: 'c3', estimativa: est(14), erro: null },
    ]);
    expect(rotuloEta('c1', etas)).toBe('Chega em ~4 min');
    expect(rotuloEta('c2', etas)).toBe('Sem motoristas por perto');
    expect(rotuloEta('c3', etas)).toBe('Sem motoristas por perto');
    // Categoria fora do lote (ainda carregando): sem rótulo, a tela usa o fallback.
    expect(rotuloEta('c9', etas)).toBeNull();
  });
});
