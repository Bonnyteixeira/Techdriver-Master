import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { secureStorage } from '@core/storage/secureStore';
import { Env } from '@core/config/env';
import { emitForceLogout } from '@core/auth/authEvents';

export function applyInterceptors(instance: AxiosInstance): void {
  // Injeta token em todas as requisições
  instance.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    const token = await secureStorage.getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  // Refresh automático em 401 — usa instância isolada para evitar ciclo
  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

      if (error.response?.status === 401 && !original._retry) {
        original._retry = true;
        try {
          const refreshToken = await secureStorage.getRefreshToken();
          const { data } = await axios.post(
            `${Env.API_URL}/auth/refresh`,
            { refreshToken },
            { headers: { 'Content-Type': 'application/json' } },
          );
          // Backend devolve access_token/refresh_token (snake_case, plano) —
          // não { accessToken, refreshToken } como este código lia antes.
          await secureStorage.setToken(data.data.access_token);
          await secureStorage.setRefreshToken(data.data.refresh_token);
          original.headers.Authorization = `Bearer ${data.data.access_token}`;
          return instance(original);
        } catch {
          // Refresh falhou de vez (refresh token expirado/inválido, ou o
          // endpoint de refresh está fora do ar) — a sessão é irrecuperável.
          // Limpar só o SecureStore não bastava: o AuthContext.user
          // continuava setado em memória e o app ficava preso numa tela
          // autenticada fantasma, toda chamada seguinte 401 pra sempre, sem
          // nenhum redirecionamento pro login.
          await secureStorage.clearAuth();
          emitForceLogout();
        }
      }

      return Promise.reject(error);
    },
  );
}
