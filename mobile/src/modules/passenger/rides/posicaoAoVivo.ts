import type { PosicaoMotoristaDto } from '../services/ride-request.service';

// P0-18 — posição do motorista no mapa do passageiro. A fonte é o WS
// `driver.location` (sala `ride:<id>`, alimentada pelo mesmo ping que grava a
// trilha em tracking_locations) + GET /corridas/:id/motorista/posicao na
// abertura da tela. Aqui só as regras puras: aceitar o evento certo e na ordem
// certa, e dizer quando a posição ficou velha demais para ser "ao vivo".

export interface EventoPosicaoMotorista {
  rideId: string;
  lat: number;
  lng: number;
  heading?: number | null;
  speed?: number | null;
  // O ping REST manda `recordedAt` (hora do GPS); o handler WS antigo, `timestamp`.
  recordedAt?: string;
  timestamp?: string;
}

/** Sem ping há mais que isto, o mapa avisa "sem sinal do motorista". */
export const POSICAO_VELHA_MS = 60 * 1000;

const valida = (lat: unknown, lng: unknown) =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
  && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

/**
 * Aplica um `driver.location` à posição atual. Ignora evento de outra corrida,
 * coordenada inválida e ping mais velho que o que já está no mapa (eventos
 * fora de ordem depois de uma reconexão não podem fazer o carro "voltar").
 */
export function aplicarEventoPosicao(
  atual: PosicaoMotoristaDto | null,
  evento: EventoPosicaoMotorista,
  corridaId: string,
): PosicaoMotoristaDto | null {
  if (!evento || evento.rideId !== corridaId || !valida(evento.lat, evento.lng)) return atual;
  const recordedAt = evento.recordedAt ?? evento.timestamp ?? new Date().toISOString();
  if (atual && Date.parse(recordedAt) < Date.parse(atual.recordedAt)) return atual;
  return { lat: evento.lat, lng: evento.lng, heading: evento.heading ?? null, speed: evento.speed ?? null, recordedAt };
}

export function posicaoVelha(posicao: PosicaoMotoristaDto | null, agora = Date.now()): boolean {
  return !posicao || agora - Date.parse(posicao.recordedAt) > POSICAO_VELHA_MS;
}
