jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), patch: jest.fn() } }));

import { api } from '@core/api/axios';
import { progressionService, formatarCriterio, progressoCriterio, dataCurta, ItemCriterio } from './progression.service';

const item = (o: Partial<ItemCriterio>): ItemCriterio => ({
  criterio: 'CORRIDAS', rotulo: 'Corridas', exigido: 100, atual: 50, ok: false, semAmostra: false, soAcesso: true, ...o,
});

describe('Progressão — Minha evolução no app', () => {
  beforeEach(() => jest.clearAllMocks());

  it('busca a evolução do motorista logado (envelope { data })', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: { progressaoAtiva: true, categorias: [] } } });
    const r = await progressionService.obter();
    expect(api.get).toHaveBeenCalledWith('/progressao/me');
    expect(r.progressaoAtiva).toBe(true);
  });

  it('pausa/retoma o recebimento de uma categoria', async () => {
    (api.patch as jest.Mock).mockResolvedValue({ data: { progressaoAtiva: true, categorias: [] } });
    await progressionService.alterarRecebimento('cat-1', false);
    expect(api.patch).toHaveBeenCalledWith('/progressao/me/categorias/cat-1', { recebendo: false });
  });

  it('formata critérios (nota com 2 casas, taxas em %, sem dado = —)', () => {
    expect(formatarCriterio('NOTA', 4.856)).toBe('4,86');
    expect(formatarCriterio('ACEITACAO', 87.5)).toBe('87,5%');
    expect(formatarCriterio('CORRIDAS', 1200)).toBe('1.200');
    expect(formatarCriterio('CANCELAMENTO', null)).toBe('—');
  });

  it('progresso do critério: cumprido = 100%, cancelamento quanto menor melhor', () => {
    expect(progressoCriterio(item({ ok: true }))).toBe(1);
    expect(progressoCriterio(item({ atual: 25 }))).toBe(0.25);
    expect(progressoCriterio(item({ criterio: 'CANCELAMENTO', exigido: 10, atual: 20 }))).toBe(0.5);
    expect(progressoCriterio(item({ atual: null }))).toBe(0);
  });

  it('data curta não desloca o dia de uma data pura (fuso)', () => {
    expect(dataCurta('2026-06-30')).toBe('30/06/2026');
    expect(dataCurta(null)).toBe('—');
  });
});
