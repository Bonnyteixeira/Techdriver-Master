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

  // Fila compartilhada do refresh em andamento — o backend faz ROTAÇÃO do
  // refresh token a cada uso (auth.service.ts refresh(): updateRefreshToken
  // sobrescreve, o token antigo passa a falhar no bcrypt.compare seguinte).
  // Telas como a de Solicitar Corrida disparam várias chamadas quase juntas
  // (favoritos, geocode reverso, autocomplete...); se o access token já
  // expirou, todas voltam 401 ao mesmo tempo. Sem essa fila, cada uma lia o
  // refreshToken (ainda o antigo) e chamava /auth/refresh por conta própria:
  // a primeira tinha sucesso e girava o token, e todas as demais chegavam ao
  // backend com o token já invalidado, caíam no catch, chamavam
  // clearAuth()+emitForceLogout() e derrubavam a sessão inteira no meio da
  // digitação do endereço (as sugestões nunca completavam). Agora só a
  // primeira 401 dispara o refresh de fato; as concorrentes esperam a mesma
  // promise e reusam o token novo.
  let refreshPromise: Promise<string> | null = null;

  async function doRefresh(): Promise<string> {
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
    return data.data.access_token;
  }

  // Refresh automático em 401 — usa instância isolada para evitar ciclo
  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
      // /auth/logout e /auth/refresh nunca podem entrar no fluxo de
      // retry-com-refresh abaixo — achado real: authService.logout() chama
      // POST /auth/logout por esta MESMA instância (com token já limpo pelo
      // catch abaixo), toma 401, cai aqui de novo, tenta refresh (também
      // falha, refresh token já invalidado), cai no catch de novo, chama
      // emitForceLogout() de novo → logout() de novo → looping infinito até
      // o rate-limit (100 req/min) barrar as duas rotas e travar a UI no
      // meio do fluxo (autocomplete de endereço e "Procurando motorista"
      // nunca completavam por causa disso). Um 401 nessas duas rotas já
      // significa sessão morta — não há o que renovar.
      // /auth/login e /auth/biometric/token também: 401 ali é credencial
      // errada, não sessão expirada — o refresh falharia e o forceLogout
      // apagaria a biometria do aparelho por causa de uma senha digitada errado.
      const isAuthEndpoint = ['/auth/refresh', '/auth/logout', '/auth/login', '/auth/biometric/token'].some((p) => original.url?.includes(p));

      if (error.response?.status === 401 && !original._retry && !isAuthEndpoint) {
        original._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = doRefresh().finally(() => { refreshPromise = null; });
          }
          const accessToken = await refreshPromise;
          original.headers.Authorization = `Bearer ${accessToken}`;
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
