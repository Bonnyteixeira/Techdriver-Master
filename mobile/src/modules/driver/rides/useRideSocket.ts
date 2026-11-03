import { useEffect, useRef, useState } from 'react';
import { entrarNaSalaDaCorrida, getSocket } from '@core/api/socket';

export interface RideCancelledEvent {
  corridaId: string;
  motivo: string;
  descricao: string | null;
}

// Card 02 — Corrida Aceita. Entra na sala real `ride:<id>` (EventsGateway,
// backend/src/events/events.gateway.ts) e escuta os eventos que este card
// precisa: `ride.cancelled` (encerra o card, volta pro motorista Online) e
// `driver.near_pickup`/`RIDE_FINISHING` (usados por RideLifecycleContainer).
// Fallback: se o socket não conectar (rede/proxy), a tela segue funcional
// via fetch único de GET /corridas/aceita-atual — nunca depende só disto.
//
// NÃO desconecta o socket compartilhado no cleanup (antes desconectava, ver
// `disconnectSocketIfIdle` em core/api/socket.ts) — a troca
// RideAcceptedContainer → RideLifecycleContainer desmonta esta instância do
// hook e monta outra na mesma renderização (mesmo corridaId, fase seguinte
// da MESMA corrida), o que desconectava e reconectava o socket exatamente no
// momento em que a corrida está mudando de fase, arriscando perder um
// `driver.near_pickup`/`RIDE_FINISHING` durante o handshake. Quem realmente
// sabe que o motorista saiu do fluxo da corrida (voltou pra Home) é que
// desconecta agora — ver `finish()`/`handleCancelled` nos containers.
export function useRideSocket(corridaId: string | null, onCancelled: (evt: RideCancelledEvent) => void) {
  const [nearPickup, setNearPickup] = useState(false);
  // Estado 08 — Chegada ao Destino. Espelha TrackingService.detectarZonaDeDestino
  // no backend: assim que o motorista entra a 100m do destino, o servidor
  // emite RIDE_FINISHING na sala ride:<id> — usado pra abrir automaticamente
  // o Card "Finalizar Corrida" sem depender só de polling.
  const [rideFinishing, setRideFinishing] = useState(false);
  // Dinâmica de paradas — espelha TrackingService.detectarZonaDeParada: ao
  // entrar a 100m da próxima parada não visitada, o servidor emite
  // driver.near_stop com o índice dela. Só uma dica visual (mesmo espírito
  // de nearPickup) — a transição real continua manual via botão.
  const [nearStopIndex, setNearStopIndex] = useState<number | null>(null);
  const onCancelledRef = useRef(onCancelled);
  onCancelledRef.current = onCancelled;

  useEffect(() => {
    setRideFinishing(false);
    setNearStopIndex(null);
    if (!corridaId) return undefined;

    const socket = getSocket();
    // P0-19 — pelo registro de salas: volta à sala sozinho depois de reconectar.
    const sairDaSala = entrarNaSalaDaCorrida(corridaId);

    const handleCancelled = (evt: RideCancelledEvent) => {
      if (evt.corridaId !== corridaId) return;
      onCancelledRef.current(evt);
    };
    const handleNearPickup = (evt: { corridaId: string }) => {
      if (evt.corridaId === corridaId) setNearPickup(true);
    };
    const handleRideFinishing = (evt: { corridaId: string }) => {
      if (evt.corridaId === corridaId) setRideFinishing(true);
    };
    const handleNearStop = (evt: { corridaId: string; paradaIndex: number }) => {
      if (evt.corridaId === corridaId) setNearStopIndex(evt.paradaIndex);
    };

    socket.on('ride.cancelled', handleCancelled);
    socket.on('driver.near_pickup', handleNearPickup);
    socket.on('RIDE_FINISHING', handleRideFinishing);
    socket.on('driver.near_stop', handleNearStop);

    return () => {
      sairDaSala();
      socket.off('ride.cancelled', handleCancelled);
      socket.off('driver.near_pickup', handleNearPickup);
      socket.off('RIDE_FINISHING', handleRideFinishing);
      socket.off('driver.near_stop', handleNearStop);
    };
  }, [corridaId]);

  return { nearPickup, rideFinishing, nearStopIndex };
}
