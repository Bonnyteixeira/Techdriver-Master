import { useState, useCallback } from "react";
import { useSocket } from "./useSocket";

export type RideEventType =
  | "ride.requested"
  | "ride.accepted"
  | "ride.driver_arrived"
  | "ride.completed"
  | "ride.cancelled";

export interface RideEvent {
  type: RideEventType;
  rideId: string;
  timestamp: string;
  [key: string]: any;
}

/**
 * Hook para motoristas — recebe eventos de corridas em tempo real.
 * Motoristas ficam no room tenant:{tenantId} e recebem ride.requested.
 * Ao aceitar, entram em ride:{rideId} e recebem os demais eventos.
 */
export function useRideEvents(active = true) {
  const [pendingRides, setPendingRides] = useState<RideEvent[]>([]);
  const [activeRide, setActiveRide] = useState<RideEvent | null>(null);
  const [lastEvent, setLastEvent] = useState<RideEvent | null>(null);

  const { emit } = useSocket(
    {
      "ride.requested": (data: any) => {
        const ev: RideEvent = { ...data, type: "ride.requested" };
        setLastEvent(ev);
        setPendingRides((prev) => [ev, ...prev.slice(0, 9)]); // keep last 10
      },
      "ride.accepted": (data: any) => {
        const ev: RideEvent = { ...data, type: "ride.accepted" };
        setLastEvent(ev);
        setActiveRide(ev);
        setPendingRides((prev) => prev.filter((r) => r.rideId !== data.rideId));
      },
      "ride.driver_arrived": (data: any) => {
        setLastEvent({ ...data, type: "ride.driver_arrived" });
      },
      "ride.completed": (data: any) => {
        setLastEvent({ ...data, type: "ride.completed" });
        setActiveRide(null);
      },
      "ride.cancelled": (data: any) => {
        const ev: RideEvent = { ...data, type: "ride.cancelled" };
        setLastEvent(ev);
        setActiveRide(null);
        setPendingRides((prev) => prev.filter((r) => r.rideId !== data.rideId));
      },
    },
    active,
  );

  const acceptRide = useCallback(
    (rideId: string, estimatedArrivalMinutes?: number) => {
      emit("ride.accept", { rideId, estimatedArrivalMinutes });
    },
    [emit],
  );

  const completeRide = useCallback(
    (rideId: string, distanciaKm: number, duracaoMinutos: number, valorTotal: number) => {
      emit("ride.complete", { rideId, distanciaKm, duracaoMinutos, valorTotal });
    },
    [emit],
  );

  const cancelRide = useCallback(
    (rideId: string, motivo: string, cancelledBy: "DRIVER" | "PASSENGER") => {
      emit("ride.cancel", { rideId, motivo, cancelledBy });
    },
    [emit],
  );

  const signalArrived = useCallback(
    (rideId: string) => {
      emit("ride.arrived", { rideId });
    },
    [emit],
  );

  return {
    pendingRides,
    activeRide,
    lastEvent,
    acceptRide,
    completeRide,
    cancelRide,
    signalArrived,
  };
}
