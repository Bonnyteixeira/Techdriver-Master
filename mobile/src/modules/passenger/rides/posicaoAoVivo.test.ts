import { POSICAO_VELHA_MS, aplicarEventoPosicao, posicaoVelha } from './posicaoAoVivo';

describe('P0-18 — posição do motorista ao vivo no mapa do passageiro', () => {
  const ev = (over = {}) => ({ rideId: 'r1', lat: -21.1, lng: -48.9, heading: 90, speed: 7, recordedAt: '2026-11-02T10:00:10.000Z', ...over });

  it('aplica `driver.location` da própria corrida (antes: nenhum consumidor do evento)', () => {
    expect(aplicarEventoPosicao(null, ev(), 'r1')).toEqual({ lat: -21.1, lng: -48.9, heading: 90, speed: 7, recordedAt: '2026-11-02T10:00:10.000Z' });
  });

  it('ignora evento de outra corrida e coordenada inválida', () => {
    expect(aplicarEventoPosicao(null, ev({ rideId: 'r2' }), 'r1')).toBeNull();
    expect(aplicarEventoPosicao(null, ev({ lat: 999 }), 'r1')).toBeNull();
    expect(aplicarEventoPosicao(null, ev({ lng: Number.NaN }), 'r1')).toBeNull();
  });

  it('ping fora de ordem (reconexão) não faz o carro voltar', () => {
    const atual = aplicarEventoPosicao(null, ev(), 'r1');
    expect(aplicarEventoPosicao(atual, ev({ lat: -21.2, recordedAt: '2026-11-02T10:00:05.000Z' }), 'r1')).toBe(atual);
    expect(aplicarEventoPosicao(atual, ev({ lat: -21.2, recordedAt: '2026-11-02T10:00:15.000Z' }), 'r1')?.lat).toBe(-21.2);
  });

  it('aceita o formato antigo do handler WS (`timestamp`)', () => {
    const p = aplicarEventoPosicao(null, { rideId: 'r1', lat: 1, lng: 2, timestamp: '2026-11-02T10:00:00.000Z' }, 'r1');
    expect(p?.recordedAt).toBe('2026-11-02T10:00:00.000Z');
  });

  it('marca posição velha depois do limite', () => {
    const p = aplicarEventoPosicao(null, ev(), 'r1');
    const t = Date.parse('2026-11-02T10:00:10.000Z');
    expect(posicaoVelha(p, t + 1000)).toBe(false);
    expect(posicaoVelha(p, t + POSICAO_VELHA_MS + 1)).toBe(true);
    expect(posicaoVelha(null)).toBe(true);
  });
});
