import { RideStopPoint } from '../types/rideRequest.types';

// P0-14 — mesmo teto do backend (MAX_PARADAS_CORRIDA em
// backend/src/corridas/dto/create-corrida.dto.ts). O limite que vale é o do
// servidor; aqui só evita oferecer a 4ª parada.
export const MAX_PARADAS = 3;

export type RoutePoint = { address: string; lat: number; lng: number };
export type MapCoord = { latitude: number; longitude: number };

// Contrato do backend é `endereco` (ParadaDto). O app mandava `address` e o
// `forbidNonWhitelisted` recusava a corrida inteira com 400.
export function paradasParaPayload(stops: RoutePoint[]): RideStopPoint[] {
  return stops.slice(0, MAX_PARADAS).map((p) => ({ endereco: p.address, lat: p.lat, lng: p.lng }));
}

// Linha desenhada no mapa da confirmação. A rota calculada só serve quando
// passa pelas paradas (`incluiParadas`): uma rota origem→destino direta
// desenhada numa corrida com paradas mostrava um trajeto que a corrida não faz.
// Sem rota válida, liga os pontos na ordem origem → paradas → destino.
export function pontosDaPolyline(
  origin: RoutePoint | null, stops: RoutePoint[], destination: RoutePoint | null,
  rota: { pontos: MapCoord[]; incluiParadas: boolean } | null,
): MapCoord[] {
  if (rota && rota.pontos.length > 1 && (stops.length === 0 || rota.incluiParadas)) return rota.pontos;
  return [origin, ...stops, destination]
    .filter((p): p is RoutePoint => !!p)
    .map((p) => ({ latitude: p.lat, longitude: p.lng }));
}

// Decodificador padrão de polyline do Google (Directions/Routes) — só usado
// pro desenho visual da rota no mapa, nunca pro cálculo de preço.
export function decodePolyline(encoded: string): MapCoord[] {
  const points: MapCoord[] = [];
  let index = 0, lat = 0, lng = 0;
  while (index < encoded.length) {
    let result = 1, shift = 0, b: number;
    do { b = encoded.charCodeAt(index++) - 63 - 1; result += b << shift; shift += 5; } while (b >= 0x1f);
    lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    result = 1; shift = 0;
    do { b = encoded.charCodeAt(index++) - 63 - 1; result += b << shift; shift += 5; } while (b >= 0x1f);
    lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    points.push({ latitude: lat * 1e-5, longitude: lng * 1e-5 });
  }
  return points;
}

/**
 * COMP-F2-01 — a linha do mapa vem da MESMA rota que deu a distância/preço
 * exibidos: a polyline da estimativa do servidor (rota real, já passando pelas
 * paradas). Antes a tela pedia outra rota ao /tracking/route só para desenhar,
 * e a distância mostrada (estimativa) e a linha (Directions) podiam divergir.
 * Estimativa no fallback em linha reta (`polyline` null) → null, e
 * pontosDaPolyline liga os pontos em linha reta, coerente com o cálculo.
 */
export function rotaDaEstimativa(estimate: { polyline?: string | null } | null | undefined): { pontos: MapCoord[]; incluiParadas: boolean } | null {
  if (!estimate?.polyline) return null;
  const pontos = decodePolyline(estimate.polyline);
  return pontos.length > 1 ? { pontos, incluiParadas: true } : null;
}
