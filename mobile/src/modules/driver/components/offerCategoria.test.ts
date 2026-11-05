import { rotuloCategoriaOferta } from './offerCategoria';

describe('F4-11 — nome da categoria no card da oferta', () => {
  it('mostra o nome da categoria pedida', () => {
    expect(rotuloCategoriaOferta({ categoria: { id: 'cat-1', name: ' Executivo ', iconUrl: null } })).toBe('Executivo');
  });

  it('corrida sem categoria (id vazio, "Não especificada") não mostra rótulo', () => {
    expect(rotuloCategoriaOferta({ categoria: { id: '', name: 'Não especificada', iconUrl: null } })).toBeNull();
    expect(rotuloCategoriaOferta({ categoria: { id: 'cat-1', name: '', iconUrl: null } })).toBeNull();
  });
});
