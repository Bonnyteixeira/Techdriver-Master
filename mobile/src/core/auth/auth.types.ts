import { USER_ROLE } from '@core/config/constants';

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatarUrl?: string;
  franchiseId?: string;
  driverStatus?: 'under_review' | 'approved' | 'rejected' | 'blocked';
  biometricEnabled?: boolean;
  lastBiometricLoginAt?: string | null;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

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
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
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
  justLoggedIn: boolean;
  consumeJustLoggedIn: () => void;
};
