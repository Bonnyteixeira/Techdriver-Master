import { pontoSeguro } from './pontoSeguro';

describe('pontoSeguro — coordenada que entra na solicitação nunca chega NaN ao mapa (crash real em aparelho)', () => {
  it('coordenadas em TEXTO (decimal do Postgres) viram número', () => {
    expect(pontoSeguro({ address: 'Praça da Matriz', lat: '-21.1378000', lng: '-48.9728000' })).toEqual({ address: 'Praça da Matriz', lat: -21.1378, lng: -48.9728 });
  });

  it('a média de origem e destino deixa de concatenar texto', () => {
    const o = pontoSeguro({ address: 'o', lat: -21.1633, lng: -48.9684 })!;
    const d = pontoSeguro({ address: 'd', lat: '-21.1378000', lng: '-48.9728000' })!;
    expect(Number.isFinite((o.lat + d.lat) / 2)).toBe(true);
  });

  it('valores inválidos são recusados (null), nunca repassados', () => {
    for (const p of [
      { address: 'x', lat: 'abc', lng: '1' }, { address: 'x', lat: null, lng: 1 }, { address: 'x', lat: undefined, lng: 1 },
      { address: 'x', lat: NaN, lng: 1 }, { address: 'x', lat: 91, lng: 1 }, { address: 'x', lat: 1, lng: 181 },
    ]) expect(pontoSeguro(p as any)).toBeNull();
    expect(pontoSeguro(null)).toBeNull();
  });
});
