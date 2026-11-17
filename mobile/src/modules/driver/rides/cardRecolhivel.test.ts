import { recolhidoAposMudanca, tituloDaFase } from './cardRecolhivel';

describe('F5-09 — card da etapa recolhível sobre o mapa em tela cheia (PRD mobile §14.3)', () => {
  it('fase nova sempre reabre o card (ação nova a fazer)', () => {
    expect(recolhidoAposMudanca('en_route', 'waiting', true)).toBe(false);
    expect(recolhidoAposMudanca('in_progress', 'finish', true)).toBe(false);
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
