import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from './auth.service';
import { secureStorage } from '@core/storage/secureStore';
import { AuthContextValue, AuthUser, LoginPayload } from './auth.types';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Garante que isLoading=false em no máximo 1.5s, independente de erros ou lentidão do SecureStore
    const fallback = setTimeout(() => setIsLoading(false), 1500);

    (async () => {
      try {
        const token = await secureStorage.getToken();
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
  }, []);

  const logout = useCallback(async () => {
    // Limpa a sessão local imediatamente — não bloqueia o redirecionamento
    // esperando a chamada de rede (que pode travar até o timeout se o backend estiver fora do ar)
    setUser(null);
    authService.logout().catch(() => {});
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await authService.getMe();
    setUser(me);
  }, []);

  const value = useMemo(
    () => ({ user, isAuthenticated: !!user, isLoading, login, logout, refreshUser }),
    [user, isLoading, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
