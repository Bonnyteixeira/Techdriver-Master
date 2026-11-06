import { textoEta } from './etaCorrida';

describe('F5-02 — texto do ETA', () => {
  const eta = { alvo: 'EMBARQUE' as const, minutos: 9, distanciaKm: 4.2, fonte: 'ROTA_REAL' as const, calculadoAt: '' };

  it('rota real até o embarque, a parada e o destino', () => {
    expect(textoEta(eta)).toBe('Motorista chega em 9 min (4,2 km)');
    expect(textoEta({ ...eta, alvo: 'PARADA' })).toBe('Próxima parada em 9 min (4,2 km)');
    expect(textoEta({ ...eta, alvo: 'DESTINO', minutos: 1 })).toBe('Chegada ao destino em menos de 1 min (4,2 km)');
  });

  it('fallback em linha reta é marcado como aproximado; sem ETA, nada', () => {
    expect(textoEta({ ...eta, fonte: 'ESTIMATIVA_LINHA_RETA' })).toBe('Motorista chega em cerca de 9 min (4,2 km)');
    expect(textoEta(null)).toBeNull();
  });
});
