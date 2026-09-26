import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { captureException } from "../lib/sentry";

// Fallback relativo (não "http://localhost:3001") — funciona tanto no proxy do Vite em
// dev quanto no proxy do nginx em produção (docker-compose), sem apontar silenciosamente
// para localhost caso VITE_API_BASE_URL não seja injetada no build.
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

// Sessão em cookie HttpOnly (2026-09-25): o access e o refresh token vivem SÓ em
// cookies que o JavaScript não lê (HttpOnly, Secure, SameSite=Strict) — o
// navegador os envia sozinho. Um script injetado na página (XSS) não consegue
// mais copiar a sessão. O header abaixo pede ao backend o "modo cookie" e é a
// segunda defesa contra CSRF (backend/src/auth/session-cookies.ts).
export const HEADER_MODO_SESSAO = { "X-Auth-Mode": "cookie" } as const;

// Chaves do modelo antigo (token no localStorage) — apagadas na primeira carga
// desta versão, para não deixar um token velho legível por script.
const CHAVES_LEGADAS = ["@techdriver:token", "@techdriver:refresh"];
export function limparTokensLegados(): void {
  try {
    CHAVES_LEGADAS.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage bloqueado: nada a limpar */
  }
}
limparTokensLegados();

export const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: { "Content-Type": "application/json", ...HEADER_MODO_SESSAO },
});

// Rotas de autenticação nunca disparam o refresh automático (evita laço).
const ROTAS_SEM_REFRESH = [
  "/auth/login", "/auth/refresh", "/auth/logout", "/auth/mfa/validate",
  "/auth/mfa/setup-token", "/auth/mfa/verify-setup-token", "/auth/complete-password-change",
];

// Um único refresh por vez: requests que tomam 401 juntos esperam o mesmo.
let refreshEmAndamento: Promise<void> | null = null;
export function renovarSessao(): Promise<void> {
  if (!refreshEmAndamento) {
    refreshEmAndamento = axios
      .post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true, headers: { ...HEADER_MODO_SESSAO } })
      .then(() => undefined)
      .finally(() => { refreshEmAndamento = null; });
  }
  return refreshEmAndamento;
}

function irParaLogin() {
  if (!window.location.pathname.startsWith("/login")) window.location.href = "/login";
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    const url = original?.url ?? "";

    if (error.response?.status !== 401 || original?._retry || ROTAS_SEM_REFRESH.some((r) => url.endsWith(r))) {
      // Fase 2 (observabilidade) — só reporta falha real (5xx/sem resposta), igual ao
      // HttpExceptionFilter do backend: 4xx esperado (validação, RBAC, não encontrado)
      // não deve poluir o monitoramento de erros.
      if (!error.response || error.response.status >= 500) {
        captureException(error);
      }
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      await renovarSessao(); // o backend regrava os cookies; o corpo não traz token
      return api(original);
    } catch {
      // /auth/me é a sondagem de sessão do AuthContext: sem sessão, quem decide
      // o redirecionamento é a rota protegida, não o interceptor.
      if (!url.endsWith("/auth/me")) irParaLogin();
      return Promise.reject(error);
    }
  },
);

export default api;
