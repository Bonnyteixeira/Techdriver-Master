import { USER_ROLE } from '@core/config/constants';

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatarUrl?: string;
  // Achado real em teste de dispositivo (2026-09) — o backend sempre devolve
  // `tenantId` (nunca `franchiseId`, que não existe na resposta real e
  // nunca foi lido em lugar nenhum do app). É a fonte de verdade real da
  // franquia da CONTA logada — ver AuthContext (sincroniza com useAppStore
  // .tenantId no login/boot).
  tenantId?: string | null;
  driverStatus?: 'under_review' | 'approved' | 'rejected' | 'blocked';
  biometricEnabled?: boolean;
  lastBiometricLoginAt?: string | null;
  preferredLanguage?: string;
  preferredTheme?: string;
  notificationSoundId?: string;
  notificationVolume?: number;
  vibrationMode?: string;
  newRideSoundId?: string;
  notificationRepeatMode?: string;
  mfaEnabled?: boolean;
  lastDeviceId?: string | null;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

// P0-15 — resultado de cada etapa do login: sessão pronta ou a próxima
// etapa exigida pelo backend (com o tempToken de curta duração).
export type LoginStep =
  | { kind: 'session'; user: AuthUser }
  | { kind: 'mfa'; tempToken: string }
  | { kind: 'mfa_setup'; tempToken: string }
  | { kind: 'password_change'; tempToken: string };

export type LoginPayload = {
  email: string;
  password: string;
};

export type RegisterPassengerPayload = {
  name: string;
  lastName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  password: string;
  selfieUri: string;
};

export type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  // Devolve a próxima etapa quando o backend exige MFA/troca de senha; a
  // sessão só é montada quando o passo é 'session' (P0-15).
  login: (payload: LoginPayload) => Promise<LoginStep>;
  // Conclui uma etapa intermediária (MFA, setup de MFA, troca de senha).
  continueLogin: (step: () => Promise<LoginStep>) => Promise<LoginStep>;
  // Digital/rosto na tela de Login — lança Error('biometric_cancelled' |
  // 'biometric_unavailable' | 'biometric_needs_password') ou erro de rede.
  loginWithBiometrics: () => Promise<void>;
  // `preserveBiometrics`: só a saída voluntária ("Encerrar Sessão") passa
  // true — mantém a preferência de biometria ativa pra próxima abertura.
  // Bloqueio automático e limite de tentativas na tela biométrica NUNCA
  // passam isso (permanece false, o padrão), pois ali a desativação é uma
  // medida de segurança deliberada.
  logout: (options?: { preserveBiometrics?: boolean }) => Promise<void>;
  refreshUser: () => Promise<void>;
  // Biometria — camada opcional sobre a sessão já autenticada (ver AppNavigator).
  // biometricEnabled: lido do SecureStore no boot, é a preferência do usuário
  // neste aparelho. biometricUnlocked: estado só de sessão (nunca persistido),
  // vira true quando a tela biométrica confirma a identidade nesta abertura do
  // app — reseta a cada novo boot, então o usuário sempre precisa confirmar de
  // novo depois de fechar o app.
  biometricEnabled: boolean;
  biometricUnlocked: boolean;
  setBiometricEnabledLocal: (enabled: boolean) => void;
  confirmBiometricUnlock: () => void;
  // Bloqueio Automático (Central de Segurança) — força a tela de
  // reautenticação (biométrica, ou login completo se a biometria estiver
  // desativada) na próxima vez que o app for renderizado.
  lockApp: () => void;
  justLoggedIn: boolean;
  consumeJustLoggedIn: () => void;
};
