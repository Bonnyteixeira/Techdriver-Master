import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from './auth.service';
import { secureStorage } from '@core/storage/secureStore';
import { AuthContextValue, AuthUser, LoginPayload, LoginStep } from './auth.types';
import { registerForceLogout } from './authEvents';
import { device } from '@core/security/device';
import { useAppStore } from '@store/app.store';

// Achado real em teste de dispositivo real (2026-09) — `useAppStore.tenantId`
// só era setado pela CountryScreen do onboarding (ver app.store.ts) e NUNCA
// re-sincronizado no login. Uma conta real logada num aparelho onde o
// onboarding tinha escolhido outra cidade/franquia (reinstalação, ou apenas
// escolha errada antes de "Já tem uma conta?") ficava com `tenantId`
// divergente do tenant real do usuário pro resto da sessão — toda chamada
// que passa esse tenantId (ex.: GET /passengers/me/available-services)
// recebe 403 do backend (proteção real de isolamento de tenant, correta) e,
// como o app engole o erro (`.catch(() => {})`), a seção "Personalizar sua
// viagem" simplesmente nunca aparece, sem nenhuma explicação. Uma conta já
// autenticada é sempre a fonte de verdade sobre seu próprio tenant — nunca a
// escolha feita no onboarding antes do login.
function syncTenantIdFromUser(user: AuthUser): void {
  if (user.tenantId) useAppStore.getState().setTenantId(user.tenantId);
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Preferência do usuário neste aparelho (persistida) — lida no boot.
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  // Estado só de sessão: nunca persistido, sempre volta a false quando o
  // AuthProvider remonta (ou seja, a cada abertura do app) — é o que faz o
  // AppNavigator voltar a exigir a tela biométrica depois de fechar/reabrir.
  const [biometricUnlocked, setBiometricUnlocked] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  useEffect(() => {
    // Garante que isLoading=false em no máximo 1.5s, independente de erros ou lentidão do SecureStore
    const fallback = setTimeout(() => setIsLoading(false), 1500);

    (async () => {
      try {
        const [token, biometricsFlag, rememberMe] = await Promise.all([
          secureStorage.getToken(),
          secureStorage.getBiometricsEnabled(),
          secureStorage.getRememberMe(),
        ]);
        setBiometricEnabledState(biometricsFlag);
        // "Permanecer Conectado" desativado (Central de Segurança) — a
        // sessão salva só sobrevive até o app ser fechado de verdade; nesta
        // reabertura (AuthProvider só monta uma vez por boot) ela é
        // descartada aqui, antes de qualquer tentativa de restaurá-la.
        if (token && !rememberMe) {
          await secureStorage.clearAuth().catch(() => {});
        } else if (token) {
          try {
            const me = await authService.getMe();
            setUser(me);
            syncTenantIdFromUser(me);
          } catch {
            await secureStorage.clearAuth().catch(() => {});
          }
        }
      } catch {
        // SecureStore falhou — continua sem usuário
      } finally {
        clearTimeout(fallback);
        setIsLoading(false);
      }
    })();
  }, []);

  // P0-15 — só monta a sessão quando a etapa devolvida é 'session'. MFA,
  // configuração de MFA e troca obrigatória de senha voltam para a tela
  // decidir a navegação, sem nenhum token gravado.
  const applyStep = useCallback((step: LoginStep): LoginStep => {
    if (step.kind === 'session') {
      setUser(step.user);
      syncTenantIdFromUser(step.user);
      // Login tradicional bem-sucedido — a Home consome esta flag uma única vez
      // pra decidir se mostra o modal de ativação de biometria.
      setJustLoggedIn(true);
    }
    return step;
  }, []);

  const login = useCallback(async (payload: LoginPayload) => applyStep(await authService.login(payload)), [applyStep]);

  const continueLogin = useCallback(async (step: () => Promise<LoginStep>) => applyStep(await step()), [applyStep]);

  // Digital/rosto na tela de Login (sem sessão). A biometria acabou de ser
  // confirmada pelo sistema, então a sessão já nasce destravada — o
  // BiometricGateScreen não pede a mesma coisa de novo em seguida.
  const loginWithBiometrics = useCallback(async () => {
    const deviceId = await device.getOrCreateDeviceId();
    const authUser = await authService.biometricTokenLogin(deviceId);
    setUser(authUser);
    syncTenantIdFromUser(authUser);
    setBiometricEnabledState(true);
    secureStorage.setBiometricsEnabled(true).catch(() => {});
    setBiometricUnlocked(true);
  }, []);

  const logout = useCallback(async (options?: { preserveBiometrics?: boolean }) => {
    // Limpa a sessão local imediatamente — não bloqueia o redirecionamento
    // esperando a chamada de rede (que pode travar até o timeout se o backend estiver fora do ar)
    setUser(null);
    setBiometricUnlocked(false);
    setJustLoggedIn(false);
    // P0-16 — a situação da conta de motorista é por sessão.
    useAppStore.getState().setDriverOperational(null);
    useAppStore.getState().setIsOnline(false);
    // Por padrão (bloqueio automático, limite de tentativas na tela
    // biométrica), a próxima abertura do app cai no Login tradicional — é
    // uma medida de segurança deliberada, não algo pra relaxar por engano.
    // A saída voluntária ("Encerrar Sessão") passa preserveBiometrics=true
    // (BR-LOGOUT-006): a preferência continua ativa, então o gate biométrico
    // volta a proteger a sessão assim que o usuário fizer login de novo
    // neste aparelho — o token em si ainda é revogado abaixo, então não dá
    // pra "entrar" sem senha, só evita reconfigurar a biometria do zero.
    // "Encerrar Sessão" também preserva a credencial do login biométrico — é
    // ela que faz a digital/rosto aparecer na tela de Login em seguida.
    if (!options?.preserveBiometrics) {
      setBiometricEnabledState(false);
      secureStorage.setBiometricsEnabled(false).catch(() => {});
      secureStorage.clearBiometricLoginCredential().catch(() => {});
    }
    authService.logout().catch(() => {});
  }, []);

  // Acorda quando o refresh automático de token (interceptors.ts) desiste de
  // vez — sem isso, o SecureStore ficava limpo mas `user` continuava setado
  // em memória, prendendo o app numa tela autenticada fantasma (toda
  // chamada seguinte 401 pra sempre, sem redirecionar pro login). Mesmo
  // caminho de logout já existente — nunca um fluxo de re-autenticação
  // separado.
  useEffect(() => registerForceLogout(() => logout()), [logout]);

  const refreshUser = useCallback(async () => {
    const me = await authService.getMe();
    setUser(me);
    syncTenantIdFromUser(me);
  }, []);

  const setBiometricEnabledLocal = useCallback((enabled: boolean) => {
    setBiometricEnabledState(enabled);
    secureStorage.setBiometricsEnabled(enabled).catch(() => {});
    // Desativar (Segurança, troca de senha) apaga também a credencial do
    // login pela tela de Login — o backend já a invalidou do lado dele.
    if (!enabled) secureStorage.clearBiometricLoginCredential().catch(() => {});
  }, []);

  const confirmBiometricUnlock = useCallback(() => {
    setBiometricUnlocked(true);
  }, []);

  // Bloqueio Automático (Central de Segurança, BR-SEC — "solicitar
  // autenticação após período de inatividade") — reaproveita exatamente o
  // mesmo portão que já existe pro cold start (biometricUnlocked=false faz o
  // AppNavigator mostrar BiometricGateScreen de novo, ver AppNavigator.tsx).
  // Nunca cria uma segunda tela/fluxo de re-autenticação.
  const lockApp = useCallback(() => {
    setBiometricUnlocked(false);
  }, []);

  const consumeJustLoggedIn = useCallback(() => {
    setJustLoggedIn(false);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      continueLogin,
      loginWithBiometrics,
      logout,
      refreshUser,
      biometricEnabled,
      biometricUnlocked,
      setBiometricEnabledLocal,
      confirmBiometricUnlock,
      lockApp,
      justLoggedIn,
      consumeJustLoggedIn,
    }),
    [user, isLoading, login, continueLogin, loginWithBiometrics, logout, refreshUser, biometricEnabled, biometricUnlocked, setBiometricEnabledLocal, confirmBiometricUnlock, lockApp, justLoggedIn, consumeJustLoggedIn],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
