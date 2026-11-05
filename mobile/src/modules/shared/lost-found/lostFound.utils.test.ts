import { formatarTaxaDevolucao, mesclarPagina, temMaisPaginas } from './lostFound.utils';

describe('F7-09 — Objetos Perdidos: paginação e taxa de devolução', () => {
  it('temMaisPaginas compara o que já está na tela com o total do servidor', () => {
    expect(temMaisPaginas({ total: 41, page: 1, limit: 20 }, 20)).toBe(true);
    expect(temMaisPaginas({ total: 41, page: 3, limit: 20 }, 41)).toBe(false);
    expect(temMaisPaginas(null, 0)).toBe(false);
  });

  it('mesclarPagina não duplica protocolo repetido entre páginas', () => {
    const r = mesclarPagina([{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }]);
    expect(r.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('formatarTaxaDevolucao mostra reais e some quando não há taxa', () => {
    expect(formatarTaxaDevolucao(1500)).toBe('R$ 15,00');
    expect(formatarTaxaDevolucao(990)).toBe('R$ 9,90');
    expect(formatarTaxaDevolucao(0)).toBeNull();
    expect(formatarTaxaDevolucao(null)).toBeNull();
  });
});
