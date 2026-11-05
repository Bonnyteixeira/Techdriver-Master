jest.mock('@core/api/axios', () => ({ api: { get: jest.fn() } }));

import { api } from '@core/api/axios';
import { performanceService, formatarTaxa, formatarNota } from './performance.service';

describe('RN-074 — desempenho do motorista no app', () => {
  it('busca o desempenho na rota do motorista logado', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: { taxaAceitacao: 80 } } });
    const r = await performanceService.obter();
    expect(api.get).toHaveBeenCalledWith('/corridas/minhas/desempenho');
    expect(r.taxaAceitacao).toBe(80);
  });

  it('taxa e nota sem dados aparecem como "—", nunca 0% ou 5,0', () => {
    expect(formatarTaxa(null)).toBe('—');
    expect(formatarNota(null)).toBe('—');
    expect(formatarTaxa(12.5)).toBe('12,5%');
    expect(formatarNota(4.8)).toBe('4,8');
  });
});
