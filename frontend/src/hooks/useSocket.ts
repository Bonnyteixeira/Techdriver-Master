import { useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { Socket } from "socket.io-client";
import { getSocket, connectSocket, disconnectSocket } from "../services/socket";

type EventHandler = (data: any) => void;

/**
 * Conecta ao gateway de eventos e gerencia listeners com cleanup automático.
 *
 * @param events  mapa de { nomeEvento: handler }
 * @param active  false para não conectar (ex: fora de uma corrida ativa)
 */
export function useSocket(
  events: Record<string, EventHandler>,
  active = true,
): { socket: Socket | null; emit: (event: string, data?: any) => void } {
  const socketRef = useRef<Socket | null>(null);
  const eventsRef = useRef(events);
  // Ref atualizada no commit (não durante o render); o layout effect roda antes
  // do effect abaixo, então o attach continua vendo os handlers mais recentes.
  useLayoutEffect(() => { eventsRef.current = events; });

  useEffect(() => {
    if (!active) return;

    const s = connectSocket();
    socketRef.current = s;

    const attached: [string, EventHandler][] = Object.entries(eventsRef.current).map(
      ([name, handler]) => {
        s.on(name, handler);
        return [name, handler];
      },
    );

    return () => {
      attached.forEach(([name, handler]) => s.off(name, handler));
    };
  }, [active]);

  const emit = useCallback((event: string, data?: any) => {
    socketRef.current?.emit(event, data);
  }, []);

  return { socket: active ? getSocket() : null, emit };
}
