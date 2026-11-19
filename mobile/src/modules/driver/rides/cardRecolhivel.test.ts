import { recolhidoAposMudanca, tituloDaFase } from './cardRecolhivel';

describe('F5-09 — card da etapa recolhível sobre o mapa em tela cheia (PRD mobile §14.3)', () => {
  it('fase nova com ação reabre o card (Cheguei, Iniciar, Finalizar)', () => {
    expect(recolhidoAposMudanca('en_route', 'waiting', true)).toBe(false);
    expect(recolhidoAposMudanca('in_progress', 'finish', true)).toBe(false);
  });

  it('corrida iniciada: o card some sozinho e o mapa fica em tela cheia (pedido do dono)', () => {
    expect(recolhidoAposMudanca('waiting', 'in_progress', false)).toBe(true);
    expect(recolhidoAposMudanca('parada', 'in_progress', false)).toBe(true);
    // App reaberto já com a corrida em andamento (retomada): idem.
    expect(recolhidoAposMudanca(null, 'in_progress', false)).toBe(true);
  });

  it('na mesma fase respeita a escolha do motorista', () => {
    expect(recolhidoAposMudanca('in_progress', 'in_progress', true)).toBe(true);
    expect(recolhidoAposMudanca('in_progress', 'in_progress', false)).toBe(false);
    expect(recolhidoAposMudanca(null, 'en_route', false)).toBe(false);
  });

  it('cada fase tem um título para a barra recolhida', () => {
    for (const f of ['en_route', 'arrived', 'waiting', 'parada', 'in_progress', 'finish']) {
      expect(tituloDaFase(f)).toMatch(/\S/);
    }
    expect(tituloDaFase('finish')).toMatch(/finalize/i);
    expect(tituloDaFase('qualquer')).toBe('Corrida em andamento');
  });
});
