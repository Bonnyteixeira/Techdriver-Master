import { useState, useEffect } from "react";
import { useSocket } from "./useSocket";

export interface DriverPosition {
  driverId: string;
  rideId: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  timestamp: string;
}

/**
 * Hook para acompanhar a posição do motorista durante uma corrida.
 * O passageiro chama este hook após aceitar a corrida para receber
 * atualizações em tempo real de localização.
 */
export function useDriverLocation(rideId: string | null) {
  const [position, setPosition] = useState<DriverPosition | null>(null);
  const [connected, setConnected] = useState(false);

  const { emit } = useSocket(
    {
      "driver.location": (data: DriverPosition) => setPosition(data),
      "connect": () => {
        setConnected(true);
        if (rideId) emit("ride.join", { rideId });
      },
      "disconnect": () => setConnected(false),
    },
    !!rideId,
  );

  // Entrar/sair da sala ao montar ou quando rideId muda
  useEffect(() => {
    if (!rideId) return;
    emit("ride.join", { rideId });
    return () => {
      emit("ride.leave", { rideId });
    };
  }, [rideId, emit]);

  return { position, connected };
}
