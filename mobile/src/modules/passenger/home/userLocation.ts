import { distanciaMetros } from '../rides/pickupAdjust';

// COMP-F1-01 — a gota do passageiro na Home segue a posição real do GPS.
// Movimento abaixo do limiar (ruído do GPS parado) não re-renderiza o mapa.
export const LIMIAR_POSICAO_METROS = 15;

type Coord = { latitude: number; longitude: number };

export function posicaoMudou(atual: Coord | null, novo: Coord, limiar = LIMIAR_POSICAO_METROS): boolean {
  if (!atual) return true;
  return distanciaMetros({ lat: atual.latitude, lng: atual.longitude }, { lat: novo.latitude, lng: novo.longitude }) >= limiar;
}
