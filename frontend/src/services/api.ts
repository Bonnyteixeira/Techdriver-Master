import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { captureException } from "../lib/sentry";

// Fallback relativo (não "http://localhost:3001") — funciona tanto no proxy do Vite em
// dev quanto no proxy do nginx em produção (docker-compose), sem apontar silenciosamente
// para localhost caso VITE_API_BASE_URL não seja injetada no build.
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const TOKEN_KEY = "@techdriver:token";
export const REFRESH_KEY = "@techdriver:refresh";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

// Inject JWT on every request
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

function processQueue(token: string) {
  refreshQueue.forEach((cb) => cb(token));
  refreshQueue = [];
}

// Auto-refresh on 401
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status !== 401 || original._retry) {
      // Fase 2 (observabilidade) — só reporta falha real (5xx/sem resposta), igual ao
      // HttpExceptionFilter do backend: 4xx esperado (validação, RBAC, não encontrado)
      // não deve poluir o monitoramento de erros.
      if (!error.response || error.response.status >= 500) {
        captureException(error);
      }
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
      window.location.href = "/login";
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((resolve) => {
        refreshQueue.push(resolve);
      }).then((token) => {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });
      const newToken: string = data.data.access_token;
      const newRefresh: string = data.data.refresh_token;

      localStorage.setItem(TOKEN_KEY, newToken);
      localStorage.setItem(REFRESH_KEY, newRefresh);

      processQueue(newToken);
      original.headers.Authorization = `Bearer ${newToken}`;
      return api(original);
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
      window.location.href = "/login";
      return Promise.reject(error);
    } finally {
      isRefreshing = false;
    }
  }
);

export default api;
