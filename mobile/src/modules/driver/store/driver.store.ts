import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ride } from '@types-app/ride';
import { RideOfferDto } from '../types/rideOffer.types';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import { DEFAULT_SOUND_ID, RECOMMENDED_FOR_RIDE_ID } from '../sounds/soundLibrary';
import { DEFAULT_VIBRATION_MODE, VibrationMode } from '../sounds/vibration';
import { DEFAULT_REPEAT_MODE, RepeatMode } from '../sounds/repeat';

type DriverState = {
  isOnline: boolean;
  activeRide: Ride | null;
  // Perfil mínimo do próprio motorista (GET /motoristas/me) — buscado uma vez
  // pelo Home e cacheado aqui, pra poder reportar GPS enquanto só "Online"
  // (POST /tracking/location exige {driverId, tenantId} explícitos, e o app
  // não tinha nenhum outro jeito de descobrir isso antes de uma corrida
  // existir). Estado de sessão — não persiste entre reaberturas do app (ver
  // partialize abaixo), busca de novo a cada sessão.
  // name/profilePhotoUrl vêm do mesmo GET /motoristas/me e alimentam o avatar
  // do menu do motorista (a selfie do autocadastro) — o AuthContext só tem o
  // User, que não guarda foto nenhuma.
  driverProfile: { id: string; tenantId: string; name?: string; profilePhotoUrl?: string | null } | null;
  // Split 2 — Card de Oferta de Corrida. Campo já existia como `incomingRide:
  // Ride | null` mas nunca foi lido em lugar nenhum (estado morto desde o
  // scaffold inicial) — retipado pro shape real vindo de
  // GET /corridas/oferta-pendente em vez de duplicar um segundo slot.
  incomingRideOffer: RideOfferDto | null;
  // Card 02 — Corrida Aceita. Corrida em andamento já aceita pelo motorista
  // logado, vinda de GET /corridas/aceita-atual (RideAcceptedContainer).
  acceptedRide: RideAcceptedDto | null;
  chargingModel: 'commission' | 'subscription' | 'hybrid' | null;
  // Preferências da Central de Som de Notificação (SomNotificacaoScreen) —
  // essas chaves persistem entre sessões (ver partialize abaixo) e também
  // sincronizam com o backend (users.notification_*, PATCH /users/me/
  // notification-preferences) via useSyncNotificationPreferences.
  notificationSoundId: string;
  notificationVolume: number;
  vibrationMode: VibrationMode;
  // BR-SOUND-003 — som de Nova Corrida, independente do geral acima (usado
  // por useNewOfferChime.ts, não pela prévia genérica da tela).
  newRideSoundId: string;
  // BR-SOUND-010 — quantas vezes repetir o alerta de Nova Corrida.
  repeatMode: RepeatMode;
  setIsOnline: (online: boolean) => void;
  setActiveRide: (ride: Ride | null) => void;
  setDriverProfile: (profile: { id: string; tenantId: string; name?: string; profilePhotoUrl?: string | null } | null) => void;
  setIncomingRideOffer: (offer: RideOfferDto | null) => void;
  setAcceptedRide: (ride: RideAcceptedDto | null) => void;
  setChargingModel: (model: 'commission' | 'subscription' | 'hybrid') => void;
  setNotificationSoundId: (id: string) => void;
  setNotificationVolume: (volume: number) => void;
  setVibrationMode: (mode: VibrationMode) => void;
  setNewRideSoundId: (id: string) => void;
  setRepeatMode: (mode: RepeatMode) => void;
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
      notificationVolume: 100,
      vibrationMode: DEFAULT_VIBRATION_MODE,
      newRideSoundId: RECOMMENDED_FOR_RIDE_ID,
      repeatMode: DEFAULT_REPEAT_MODE,
      setIsOnline: (isOnline) => set({ isOnline }),
      setActiveRide: (activeRide) => set({ activeRide }),
      setDriverProfile: (driverProfile) => set({ driverProfile }),
      setIncomingRideOffer: (incomingRideOffer) => set({ incomingRideOffer }),
      setAcceptedRide: (acceptedRide) => set({ acceptedRide }),
      setChargingModel: (chargingModel) => set({ chargingModel }),
      setNotificationSoundId: (notificationSoundId) => set({ notificationSoundId }),
      setNotificationVolume: (notificationVolume) => set({ notificationVolume }),
      setVibrationMode: (vibrationMode) => set({ vibrationMode }),
      setNewRideSoundId: (newRideSoundId) => set({ newRideSoundId }),
      setRepeatMode: (repeatMode) => set({ repeatMode }),
    }),
    {
      name: '@techdriver:driver-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        notificationSoundId: s.notificationSoundId,
        notificationVolume: s.notificationVolume,
        vibrationMode: s.vibrationMode,
        newRideSoundId: s.newRideSoundId,
        repeatMode: s.repeatMode,
      }),
    },
  ),
);
