import { posicaoMudou, LIMIAR_POSICAO_METROS } from './userLocation';

// COMP-F1-01 — marcador do passageiro acompanha o GPS (não fica parado no 1º ponto).
describe('COMP-F1-01 — posição do passageiro na Home', () => {
  const a = { latitude: -21.17, longitude: -47.81 };

  it('primeira posição sempre conta', () => {
    expect(posicaoMudou(null, a)).toBe(true);
  });

  it('ruído do GPS parado (< 15 m) não move o pin; deslocamento real move', () => {
    expect(posicaoMudou(a, { latitude: -21.17005, longitude: -47.81 })).toBe(false); // ~5,5 m
    expect(posicaoMudou(a, { latitude: -21.1697, longitude: -47.81 })).toBe(true); // ~33 m
    expect(LIMIAR_POSICAO_METROS).toBe(15);
  });
});
