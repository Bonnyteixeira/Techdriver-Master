import { atalhosDaHome } from './homeShortcuts';

// COMP-F1-02 — atalhos Casa/Trabalho na Home.
describe('COMP-F1-02 — atalhos Casa/Trabalho', () => {
  const fav = (id: string, tipo: string, lat = -21.1, lng = -47.8) => ({ id, tipo, label: tipo, address: `Rua ${id}`, lat, lng });

  it('Casa antes de Trabalho; só os salvos; "Outro" não vira atalho', () => {
    expect(atalhosDaHome([fav('t', 'TRABALHO'), fav('o', 'OUTRO'), fav('c', 'CASA')])).toEqual([
      { id: 'c', rotulo: 'Casa', destino: { address: 'Rua c', lat: -21.1, lng: -47.8 } },
      { id: 't', rotulo: 'Trabalho', destino: { address: 'Rua t', lat: -21.1, lng: -47.8 } },
    ]);
    expect(atalhosDaHome([fav('o', 'OUTRO')])).toEqual([]);
  });

  it('favorito sem coordenada válida não vira atalho (a corrida precisa do ponto)', () => {
    expect(atalhosDaHome([fav('c', 'CASA', Number.NaN, -47.8)])).toEqual([]);
  });
});
