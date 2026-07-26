import { api } from '@core/api/axios';
import { secureStorage } from '@core/storage/secureStore';
import { AuthTokens, LoginPayload, AuthUser } from './auth.types';

export const authService = {
  async login(payload: LoginPayload): Promise<{ user: AuthUser; tokens: AuthTokens }> {
    const { data } = await api.post('/auth/login', payload);
    await secureStorage.setToken(data.data.tokens.accessToken);
    await secureStorage.setRefreshToken(data.data.tokens.refreshToken);
    return data.data;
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
    await secureStorage.setToken(data.data.accessToken);
    await secureStorage.setRefreshToken(data.data.refreshToken);
    return data.data;
  },

  async getMe(): Promise<AuthUser> {
    const { data } = await api.get('/auth/me');
    return data.data;
  },

  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email });
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await api.post('/auth/reset-password', { token, password });
  },
};
