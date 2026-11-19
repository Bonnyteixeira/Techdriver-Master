import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

type AppState = {
  // true assim que o AsyncStorage termina de reidratar o store — antes disso
  // onboardingDone ainda está no default (false), e navegar por ele cedo
  // demais causaria um flash da Onboarding pra quem já tinha concluído.
  hasHydrated: boolean;
  onboardingDone: boolean;
  pendingRole: 'passenger' | 'driver' | null;
  language: 'pt' | 'en' | 'es';
  isOnline: boolean;
  // P0-16 / RN-037 — resultado de GET /motoristas/me/account-status nesta
  // sessão: null = ainda não consultado; false = conta não ATIVA (app fica
  // na tela DRIVER_ACCOUNT_STATUS, sem Online nem ofertas). Nunca persistido.
  driverOperational: boolean | null;
  devHomeRole: 'passenger' | 'driver' | null;
  // Seleção feita na CountryScreen (onboarding) — a cidade só pode ser uma
  // com franquia ATIVO (GET /public/franchise-locations); detecção por GPS
  // continua não implementada, é o usuário quem escolhe explicitamente.
  country: string;
  state: string;
  city: string;
  // Tenant/franquia resolvido a partir da cidade escolhida na Localização —
  // fonte de verdade pra todo o app a partir daí (cadastro de motorista,
  // cadastro de passageiro, login, home, corridas). Só fica null se o
  // usuário ainda não passou pela Localização.
  tenantId: string | null;
  // Badge do menu do motorista (DriverMenu → "Notificações") — sessão, não
  // persistido. Ver usePushNotifications.ts (incrementa em tempo real ao
  // chegar notification.new via socket) e NotificationsScreen.tsx (sincroniza
  // com meta.unread real ao carregar a lista, zera ao ler).
  unreadNotifications: number;
  // "Voltar" na 1ª etapa de um cadastro: o Onboarding remonta direto na
  // escolha de perfil (onde fica "Já tem uma conta? Entrar"), não na Splash.
  // Sessão — nunca persistido.
  onboardingNaEscolhaDePerfil: boolean;
  voltarParaEscolhaDePerfil: () => void;
  setOnboardingDone: (done: boolean) => void;
  setPendingRole: (role: 'passenger' | 'driver' | null) => void;
  setLanguage: (lang: 'pt' | 'en' | 'es') => void;
  setIsOnline: (online: boolean) => void;
  setDriverOperational: (operational: boolean | null) => void;
  setDevHomeRole: (role: 'passenger' | 'driver' | null) => void;
  setLocation: (location: { country: string; state: string; city: string }) => void;
  setTenantId: (tenantId: string | null) => void;
  setHasHydrated: (done: boolean) => void;
  setUnreadNotifications: (count: number) => void;
  incrementUnreadNotifications: () => void;
};

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      onboardingDone: false,
      pendingRole: null,
      language: 'pt',
      // P0-16 — nasce OFFLINE: o estado real vem do servidor (motoristas/me).
      isOnline: false,
      driverOperational: null,
      devHomeRole: null,
      country: '',
      state: '',
      city: '',
      tenantId: null,
      unreadNotifications: 0,
      onboardingNaEscolhaDePerfil: false,
      voltarParaEscolhaDePerfil: () => set({ onboardingNaEscolhaDePerfil: true, pendingRole: null, onboardingDone: false }),
      setOnboardingDone: (done) => set(done ? { onboardingDone: true, onboardingNaEscolhaDePerfil: false } : { onboardingDone: false }),
      setPendingRole: (pendingRole) => set({ pendingRole }),
      setLanguage: (language) => set({ language }),
      setIsOnline: (isOnline) => set({ isOnline }),
      setDriverOperational: (driverOperational) => set({ driverOperational }),
      setDevHomeRole: (devHomeRole) => set({ devHomeRole }),
      setLocation: (location) => set(location),
      setTenantId: (tenantId) => set({ tenantId }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      setUnreadNotifications: (unreadNotifications) => set({ unreadNotifications }),
      incrementUnreadNotifications: () => set((s) => ({ unreadNotifications: s.unreadNotifications + 1 })),
    }),
    {
      // Achado real em teste: sem o DevNavBar (removido a pedido), não havia
      // mais nenhuma forma de resetar onboardingDone/tenantId travados no
      // AsyncStorage de um aparelho já usado em testes anteriores — o app
      // ficava preso pulando direto pra Login pra sempre. Bump de versão na
      // chave força esse armazenamento antigo a ser ignorado (nome de chave
      // novo = estado nunca visto = todos os campos voltam ao default),
      // sem precisar de acesso ao aparelho.
      name: '@techdriver:app-store-v2',
      storage: createJSONStorage(() => AsyncStorage),
      // Só onboardingDone e a localização escolhida sobrevivem ao restart —
      // pendingRole/devHomeRole/isOnline são estado de sessão, não devem
      // "vazar" pro próximo boot do app.
      partialize: (s) => ({ onboardingDone: s.onboardingDone, country: s.country, state: s.state, city: s.city, tenantId: s.tenantId }),
      // App ainda em desenvolvimento: cada abertura deve recomeçar do zero
      // (Splash), mesmo que o onboarding já tenha sido concluído numa sessão
      // de teste anterior — sem isso, quem já tem conta cai direto no Login
      // e nunca mais revê o fluxo de abertura sem apagar dados do app.
      // Só reseta em __DEV__; builds de produção mantêm o onboarding
      // persistido normalmente, como deveria ser pro usuário final.
      onRehydrateStorage: () => (state) => {
        if (__DEV__) state?.setOnboardingDone(false);
        state?.setHasHydrated(true);
      },
    },
  ),
);
