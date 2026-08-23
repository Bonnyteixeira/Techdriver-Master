import { create } from 'zustand';
import { Ride, RideCategory, RideStatus } from '@types-app/ride';
import { PassengerMeDto } from '../services/passenger.service';

type Destination = { address: string; latitude: number; longitude: number } | null;

type PassengerState = {
  destination: Destination;
  selectedCategory: RideCategory | null;
  selectedPaymentMethod: string;
  activeRide: Ride | null;
  rideStatus: RideStatus | null;
  // Perfil mínimo do próprio passageiro (GET /passengers/me) — buscado uma
  // vez pela Home e cacheado aqui, mesmo padrão de driver.store.driverProfile
  // (name/profilePhotoUrl não existem no User do AuthContext).
  passengerProfile: PassengerMeDto | null;
  setDestination: (dest: Destination) => void;
  setSelectedCategory: (cat: RideCategory) => void;
  setSelectedPaymentMethod: (method: string) => void;
  setActiveRide: (ride: Ride | null) => void;
  setRideStatus: (status: RideStatus | null) => void;
  setPassengerProfile: (profile: PassengerMeDto | null) => void;
  resetRide: () => void;
};

export const usePassengerStore = create<PassengerState>((set) => ({
  destination: null,
  selectedCategory: null,
  selectedPaymentMethod: 'wallet',
  activeRide: null,
  rideStatus: null,
  passengerProfile: null,
  setDestination: (destination) => set({ destination }),
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
  setSelectedPaymentMethod: (selectedPaymentMethod) => set({ selectedPaymentMethod }),
  setActiveRide: (activeRide) => set({ activeRide }),
  setRideStatus: (rideStatus) => set({ rideStatus }),
  setPassengerProfile: (passengerProfile) => set({ passengerProfile }),
  resetRide: () => set({ destination: null, selectedCategory: null, activeRide: null, rideStatus: null }),
}));
