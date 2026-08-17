import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from './auth.service';
import { secureStorage } from '@core/storage/secureStore';
import { AuthContextValue, AuthUser, LoginPayload } from './auth.types';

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
        const [token, biometricsFlag] = await Promise.all([
          secureStorage.getToken(),
          secureStorage.getBiometricsEnabled(),
        ]);
        setBiometricEnabledState(biometricsFlag);
        if (token) {
          try {
            const me = await authService.getMe();
            setUser(me);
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

  const login = useCallback(async (payload: LoginPayload) => {
    const { user: authUser } = await authService.login(payload);
    setUser(authUser);
    // Login tradicional bem-sucedido — a Home consome esta flag uma única vez
    // pra decidir se mostra o modal de ativação de biometria.
    setJustLoggedIn(true);
  }, []);

  const logout = useCallback(async () => {
    // Limpa a sessão local imediatamente — não bloqueia o redirecionamento
    // esperando a chamada de rede (que pode travar até o timeout se o backend estiver fora do ar)
    setUser(null);
    setBiometricUnlocked(false);
    setJustLoggedIn(false);
    setBiometricEnabledState(false);
    // Por especificação: depois de um "Sair" explícito (ou de esgotar as 3
    // tentativas na tela biométrica, que também chama logout()), a próxima
    // abertura do app sempre cai no Login tradicional — nunca na tela
    // biométrica, mesmo que o usuário faça login de novo neste aparelho sem
    // reativar a opção.
    secureStorage.setBiometricsEnabled(false).catch(() => {});
    authService.logout().catch(() => {});
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await authService.getMe();
    setUser(me);
  }, []);

  const setBiometricEnabledLocal = useCallback((enabled: boolean) => {
    setBiometricEnabledState(enabled);
    secureStorage.setBiometricsEnabled(enabled).catch(() => {});
  }, []);

  const confirmBiometricUnlock = useCallback(() => {
    setBiometricUnlocked(true);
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
      logout,
      refreshUser,
      biometricEnabled,
      biometricUnlocked,
      setBiometricEnabledLocal,
      confirmBiometricUnlock,
      justLoggedIn,
      consumeJustLoggedIn,
    }),
    [user, isLoading, login, logout, refreshUser, biometricEnabled, biometricUnlocked, setBiometricEnabledLocal, confirmBiometricUnlock, justLoggedIn, consumeJustLoggedIn],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
