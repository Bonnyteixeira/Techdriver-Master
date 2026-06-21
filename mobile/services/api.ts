import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

// URL base da API — usa variável de ambiente ou fallback dev
const BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  Constants.expoConfig?.extra?.apiUrl ??
  'http://localhost:3001';

export const api = axios.create({
  baseURL: `${BASE_URL}/api/v1`,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// ── Interceptor de requisição: injeta o token JWT ─────────────────────────────
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = await SecureStore.getItemAsync('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (erro) => Promise.reject(erro),
);

// ── Interceptor de resposta: trata 401 e renova token ────────────────────────
api.interceptors.response.use(
  (resposta) => resposta,
  async (erro: AxiosError) => {
    const original = erro.config as AxiosRequestConfig & { _retry?: boolean };

    if (erro.response?.status === 401 && !original._retry) {
      original._retry = true;

      try {
        const refreshToken = await SecureStore.getItemAsync('refresh_token');
        if (!refreshToken) throw new Error('Sem refresh token');

        const { data } = await axios.post(`${BASE_URL}/api/v1/auth/refresh`, {
          refreshToken,
        });

        await SecureStore.setItemAsync('access_token', data.accessToken);
        await SecureStore.setItemAsync('refresh_token', data.refreshToken);

        if (original.headers) {
          original.headers.Authorization = `Bearer ${data.accessToken}`;
        }

        return api(original);
      } catch {
        await SecureStore.deleteItemAsync('access_token');
        await SecureStore.deleteItemAsync('refresh_token');
        // Emite evento para o AuthContext deslogar
        // (tratado via listener no contexto)
      }
    }

    return Promise.reject(erro);
  },
);

// ── Helper para extrair mensagem de erro da API ───────────────────────────────
export function extrairMensagemErro(erro: unknown): string {
  if (axios.isAxiosError(erro)) {
    const data = erro.response?.data as { message?: string | string[] } | undefined;
    if (data?.message) {
      return Array.isArray(data.message) ? data.message[0] : data.message;
    }
    if (erro.code === 'ECONNABORTED') return 'Tempo de conexão esgotado. Tente novamente.';
    if (erro.code === 'ERR_NETWORK') return 'Sem conexão com o servidor. Verifique sua internet.';
  }
  return 'Ocorreu um erro inesperado. Tente novamente.';
}
