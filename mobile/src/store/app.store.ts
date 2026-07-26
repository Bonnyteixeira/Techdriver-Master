import { create } from 'zustand';

type AppState = {
  onboardingDone: boolean;
  pendingRole: 'passenger' | 'driver' | null;
  language: 'pt' | 'en' | 'es';
  isOnline: boolean;
  devHomeRole: 'passenger' | 'driver' | null;
  setOnboardingDone: (done: boolean) => void;
  setPendingRole: (role: 'passenger' | 'driver' | null) => void;
  setLanguage: (lang: 'pt' | 'en' | 'es') => void;
  setIsOnline: (online: boolean) => void;
  setDevHomeRole: (role: 'passenger' | 'driver' | null) => void;
};

export const useAppStore = create<AppState>((set) => ({
  onboardingDone: false,
  pendingRole: null,
  language: 'pt',
  isOnline: true,
  devHomeRole: null,
  setOnboardingDone: (done) => set({ onboardingDone: done }),
  setPendingRole: (pendingRole) => set({ pendingRole }),
  setLanguage: (language) => set({ language }),
  setIsOnline: (isOnline) => set({ isOnline }),
  setDevHomeRole: (devHomeRole) => set({ devHomeRole }),
}));
