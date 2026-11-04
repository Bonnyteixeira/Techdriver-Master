import { estimativasPorCategoria } from './categoryEstimates';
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
