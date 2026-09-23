import { useLayoutEffect, useMemo, useRef } from "react";
import { useSocket } from "./useSocket";

// Item 04 (certificação) — substitui o polling (setInterval) das telas de
// corridas em tempo real do Painel Master (Corridas > Tempo Real,
// Monitoramento, Central Operacional Live). Dispara `onEvent()` (o refetch
// que a própria tela já tinha) sempre que qualquer evento real do ciclo de
// vida da corrida chega via WebSocket — namespace /events, sala
// `tenant:<id>`, onde todo usuário logado já entra sozinho ao conectar (ver
// backend/src/events/events.gateway.ts handleConnection). O backend só
// emite pra essa sala a partir de RideEventsService.registrar(), chamado
// pelos endpoints reais de aceitar/iniciar/chegar/finalizar/cancelar — nunca
// simulado. Não filtra tenantId aqui: o servidor já garante isso pela sala.
const RIDE_LIFECYCLE_EVENTS = [
  "RIDE_ACCEPTED",
  "DRIVER_EN_ROUTE",
  "DRIVER_ARRIVED",
  "WAITING_PASSENGER",
  "RIDE_STARTED",
  "RIDE_IN_PROGRESS",
  "RIDE_COMPLETED",
  "RIDE_CANCELLED",
] as const;

export function useCorridasRealtime(onEvent: () => void): void {
  const onEventRef = useRef(onEvent);
  // Ref atualizada no commit (não durante o render) — os handlers do socket
  // sempre chamam o onEvent mais recente sem precisar re-registrar listeners.
  useLayoutEffect(() => { onEventRef.current = onEvent; });

  const events = useMemo(
    () => Object.fromEntries(RIDE_LIFECYCLE_EVENTS.map((ev) => [ev, () => onEventRef.current()])),
    [],
  );

  useSocket(events);
}
