// TELA-12 — ajuste do ponto de embarque (pin fixo no centro do mapa, o
// passageiro arrasta o mapa). Lógica pura separada da tela para teste.

export type Ponto = { lat: number; lng: number };

/** Distância em metros (haversine) — só para decidir se vale novo reverse geocode. */
export function distanciaMetros(a: Ponto, b: Ponto): number {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Movimento menor que o limiar (tremida do dedo/arredondamento do mapa) não refaz o endereço. */
export const LIMIAR_GEOCODE_METROS = 8;

export function precisaGeocodificar(anterior: Ponto | null, novo: Ponto, limiar = LIMIAR_GEOCODE_METROS): boolean {
  return !anterior || distanciaMetros(anterior, novo) >= limiar;
}

/**
 * Até onde o embarque pode ser arrastado a partir do ponto inicial. Além
 * disso o passageiro deve buscar o endereço — evita confirmar por engano um
 * embarque em outro bairro só por ter arrastado demais o mapa.
 */
export const RAIO_MAX_AJUSTE_METROS = 1_000;

export function dentroDoRaioDeAjuste(inicial: Ponto, novo: Ponto, raio = RAIO_MAX_AJUSTE_METROS): boolean {
  return distanciaMetros(inicial, novo) <= raio;
}

/** Endereço do reverse geocode ou, sem ele, um rótulo honesto com as coordenadas. */
export function rotuloDoPonto(endereco: string | null | undefined, p: Ponto): string {
  const e = endereco?.trim();
  if (e) return e;
  return `Ponto no mapa (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})`;
}
