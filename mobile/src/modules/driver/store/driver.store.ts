import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ride } from '@types-app/ride';
import { RideOfferDto } from '../types/rideOffer.types';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import { DEFAULT_SOUND_ID } from '../sounds/soundLibrary';

type DriverState = {
  isOnline: boolean;
  activeRide: Ride | null;
  // Perfil mínimo do próprio motorista (GET /motoristas/me) — buscado uma vez
  // pelo Home e cacheado aqui, pra poder reportar GPS enquanto só "Online"
  // (POST /tracking/location exige {driverId, tenantId} explícitos, e o app
  // não tinha nenhum outro jeito de descobrir isso antes de uma corrida
  // existir). Estado de sessão — não persiste entre reaberturas do app (ver
  // partialize abaixo), busca de novo a cada sessão.
  driverProfile: { id: string; tenantId: string } | null;
  // Split 2 — Card de Oferta de Corrida. Campo já existia como `incomingRide:
  // Ride | null` mas nunca foi lido em lugar nenhum (estado morto desde o
  // scaffold inicial) — retipado pro shape real vindo de
  // GET /corridas/oferta-pendente em vez de duplicar um segundo slot.
  incomingRideOffer: RideOfferDto | null;
  // Card 02 — Corrida Aceita. Corrida em andamento já aceita pelo motorista
  // logado, vinda de GET /corridas/aceita-atual (RideAcceptedContainer).
  acceptedRide: RideAcceptedDto | null;
  chargingModel: 'commission' | 'subscription' | 'hybrid' | null;
  // Preferência de som da Galeria de Sons (SoundGalleryScreen) — só essa
  // chave persiste entre sessões (ver partialize abaixo); o resto é estado
  // de execução, não faz sentido sobreviver a fechar o app.
  notificationSoundId: string;
  setIsOnline: (online: boolean) => void;
  setActiveRide: (ride: Ride | null) => void;
  setDriverProfile: (profile: { id: string; tenantId: string } | null) => void;
  setIncomingRideOffer: (offer: RideOfferDto | null) => void;
  setAcceptedRide: (ride: RideAcceptedDto | null) => void;
  setChargingModel: (model: 'commission' | 'subscription' | 'hybrid') => void;
  setNotificationSoundId: (id: string) => void;
};

export const useDriverStore = create<DriverState>()(
  persist(
    (set) => ({
      isOnline: false,
      activeRide: null,
      driverProfile: null,
      incomingRideOffer: null,
      acceptedRide: null,
      chargingModel: null,
      notificationSoundId: DEFAULT_SOUND_ID,
      setIsOnline: (isOnline) => set({ isOnline }),
      setActiveRide: (activeRide) => set({ activeRide }),
      setDriverProfile: (driverProfile) => set({ driverProfile }),
      setIncomingRideOffer: (incomingRideOffer) => set({ incomingRideOffer }),
      setAcceptedRide: (acceptedRide) => set({ acceptedRide }),
      setChargingModel: (chargingModel) => set({ chargingModel }),
      setNotificationSoundId: (notificationSoundId) => set({ notificationSoundId }),
    }),
    {
      name: '@techdriver:driver-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ notificationSoundId: s.notificationSoundId }),
    },
  ),
);
