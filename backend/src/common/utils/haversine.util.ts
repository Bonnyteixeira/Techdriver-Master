// Estimativa de distância em linha reta entre duas coordenadas — usada em
// DispatchService (distância motorista↔origem no despacho), CorridasService
// (Card 01/02 — distâncias de embarque/corrida) e TrackingService (Card 02 —
// detecção de zona de chegada). Extraída pra cá (fora de `dispatch/`) porque
// TrackingService também precisa dela e já é importado por DispatchService —
// mantê-la em dispatch.service.ts criaria um import circular real entre os
// dois módulos.
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
