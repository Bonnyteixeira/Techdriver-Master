import { create } from 'zustand';
import { Ride } from '@types-app/ride';

type DriverState = {
  isOnline: boolean;
  activeRide: Ride | null;
  incomingRide: Ride | null;
  chargingModel: 'commission' | 'subscription' | 'hybrid' | null;
  setIsOnline: (online: boolean) => void;
  setActiveRide: (ride: Ride | null) => void;
  setIncomingRide: (ride: Ride | null) => void;
  setChargingModel: (model: 'commission' | 'subscription' | 'hybrid') => void;
};

export const useDriverStore = create<DriverState>((set) => ({
  isOnline: false,
  activeRide: null,
  incomingRide: null,
  chargingModel: null,
  setIsOnline: (isOnline) => set({ isOnline }),
  setActiveRide: (activeRide) => set({ activeRide }),
  setIncomingRide: (incomingRide) => set({ incomingRide }),
  setChargingModel: (chargingModel) => set({ chargingModel }),
}));
