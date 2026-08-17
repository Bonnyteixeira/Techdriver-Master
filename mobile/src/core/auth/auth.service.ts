import { api } from '@core/api/axios';
import { secureStorage } from '@core/storage/secureStore';
import { AuthTokens, LoginPayload, AuthUser } from './auth.types';

// Backend devolve o usuário com role em maiúsculas (Role.DRIVER = "DRIVER",
// mesmo enum de backend/src/roles/roles.enum.ts) — o app inteiro usa
// minúsculas como convenção interna (USER_ROLE em core/config/constants.ts,
// AppNavigator comparando user?.role === 'driver'). Sem essa normalização na
// borda, um motorista de verdade logando caía sempre na Home de passageiro.
function normalizeUser(raw: any): AuthUser {
  return { ...raw, role: String(raw.role).toLowerCase() };
}

export const authService = {
  async login(payload: LoginPayload): Promise<{ user: AuthUser; tokens: AuthTokens }> {
    // Achado real em teste: o backend devolve { access_token, refresh_token,
    // user } direto em data.data (snake_case, plano) — não
    // { tokens: { accessToken, refreshToken } } como este código lia antes.
    // Isso quebrava com um TypeError em TODO login, mascarado pelo catch
    // genérico da LoginScreen como "e-mail ou senha incorretos".
    const { data } = await api.post('/auth/login', payload);
    const { access_token, refresh_token, user } = data.data;
    await secureStorage.setToken(access_token);
    await secureStorage.setRefreshToken(refresh_token);
    return { user: normalizeUser(user), tokens: { accessToken: access_token, refreshToken: refresh_token, expiresIn: 0 } };
  },

  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } finally {
      await secureStorage.clearAuth();
    }
  },

  async refreshToken(): Promise<AuthTokens> {
    const refreshToken = await secureStorage.getRefreshToken();
    const { data } = await api.post('/auth/refresh', { refreshToken });
    const { access_token, refresh_token } = data.data;
    await secureStorage.setToken(access_token);
    await secureStorage.setRefreshToken(refresh_token);
    return { accessToken: access_token, refreshToken: refresh_token, expiresIn: 0 };
  },

  async getMe(): Promise<AuthUser> {
    const { data } = await api.get('/auth/me');
    return normalizeUser(data.data);
  },

  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email });
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await api.post('/auth/reset-password', { token, password });
  },

  async enableBiometric(deviceId: string): Promise<void> {
    await api.patch('/auth/biometric/enable', { deviceId });
  },

  async disableBiometric(): Promise<void> {
    await api.patch('/auth/biometric/disable');
  },

  // Backend rejeita com 403 (ForbiddenException) tanto pra biometria não
  // ativada quanto pra troca de aparelho (BR-BIO-007) — o chamador
  // (BiometricGateScreen) trata os dois casos do mesmo jeito: exige login
  // tradicional de novo, então não precisa distinguir o motivo aqui.
  async biometricLogin(deviceId: string): Promise<AuthUser> {
    const { data } = await api.post('/auth/biometric/login', { deviceId });
    return normalizeUser(data.data);
  },
};
