import {
  distanciaMetros, precisaGeocodificar, dentroDoRaioDeAjuste, rotuloDoPonto, LIMIAR_GEOCODE_METROS,
} from './pickupAdjust';

// TELA-12 — PASSENGER_PICKUP_ADJUST: pin arrastável + reverse geocode.
describe('TELA-12 — ajuste do ponto de embarque', () => {
  const base = { lat: -21.17, lng: -47.81 };
  // ~11 m para o norte (0.0001° de latitude).
  const perto = { lat: -21.1699, lng: -47.81 };

  it('distância haversine em metros', () => {
    expect(distanciaMetros(base, base)).toBe(0);
    expect(distanciaMetros(base, perto)).toBeGreaterThan(10);
    expect(distanciaMetros(base, perto)).toBeLessThan(12);
  });

  it('só refaz o endereço quando o pin andou pelo menos o limiar', () => {
    expect(precisaGeocodificar(null, base)).toBe(true);
    expect(precisaGeocodificar(base, { lat: -21.17001, lng: -47.81 })).toBe(false); // ~1 m
    expect(precisaGeocodificar(base, perto)).toBe(true);
    expect(LIMIAR_GEOCODE_METROS).toBeGreaterThan(0);
  });

  it('limita o arraste a 1 km do ponto inicial', () => {
    expect(dentroDoRaioDeAjuste(base, perto)).toBe(true);
    expect(dentroDoRaioDeAjuste(base, { lat: -21.18, lng: -47.81 })).toBe(false); // ~1,1 km
  });

  it('sem endereço do servidor mostra as coordenadas, nunca vazio', () => {
    expect(rotuloDoPonto('Rua A, 10', base)).toBe('Rua A, 10');
    expect(rotuloDoPonto('  ', base)).toBe('Ponto no mapa (-21.17000, -47.81000)');
    expect(rotuloDoPonto(null, base)).toMatch(/^Ponto no mapa/);
  });
});
