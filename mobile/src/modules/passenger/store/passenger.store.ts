import { create } from 'zustand';
import { Ride, RideCategory, RideStatus } from '@types-app/ride';

type Destination = { address: string; latitude: number; longitude: number } | null;

type PassengerState = {
  destination: Destination;
  selectedCategory: RideCategory | null;
  selectedPaymentMethod: string;
  activeRide: Ride | null;
  rideStatus: RideStatus | null;
  setDestination: (dest: Destination) => void;
  setSelectedCategory: (cat: RideCategory) => void;
  setSelectedPaymentMethod: (method: string) => void;
  setActiveRide: (ride: Ride | null) => void;
  setRideStatus: (status: RideStatus | null) => void;
  resetRide: () => void;
};

export const usePassengerStore = create<PassengerState>((set) => ({
  destination: null,
  selectedCategory: null,
  selectedPaymentMethod: 'wallet',
  activeRide: null,
  rideStatus: null,
  setDestination: (destination) => set({ destination }),
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
  setSelectedPaymentMethod: (selectedPaymentMethod) => set({ selectedPaymentMethod }),
  setActiveRide: (activeRide) => set({ activeRide }),
  setRideStatus: (rideStatus) => set({ rideStatus }),
  resetRide: () => set({ destination: null, selectedCategory: null, activeRide: null, rideStatus: null }),
}));
