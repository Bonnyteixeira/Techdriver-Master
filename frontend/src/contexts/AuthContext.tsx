import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { login as apiLogin, logout as apiLogout, validateMfa as apiValidateMfa, mfaVerifySetupToken as apiMfaVerifySetupToken, completePasswordChange as apiCompletePasswordChange, me, MeResponse } from "../services/auth.service";

export interface LoginResult {
  mfaRequired: boolean;
  tempToken?: string;
  /** RN-SEC-005: perfil exige MFA e ainda não configurou — nenhum token foi emitido, use `confirmMfaSetup` com o `tempToken` pra completar o cadastro e só então entrar. */
  mfaSetupRequired?: boolean;
  /** GATE HR — Configurações > "Forçar Troca de Senha no Primeiro Acesso": nenhum token foi emitido, use `confirmPasswordChange` com o `tempToken`. */
  passwordChangeRequired?: boolean;
}

// Em dev, defina VITE_DEV_BYPASS_AUTH=true no .env para acessar sem backend.
const DEV_BYPASS = import.meta.env.VITE_DEV_BYPASS_AUTH === "true";
const DEV_MOCK_USER: MeResponse = {
  id: "dev-user-local",
  name: "Dev Master",
  email: "admin@techdriver.com.br",
  role: "MASTER_ADMIN",
  tenantId: null,
};

interface AuthContextValue {
  user: MeResponse | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  confirmMfa: (tempToken: string, code: string) => Promise<void>;
  /** RN-SEC-005: completa o setup obrigatório de MFA e só então emite os tokens finais. */
  confirmMfaSetup: (tempToken: string, code: string) => Promise<void>;
  /** GATE HR: completa a troca de senha obrigatória e só então emite os tokens finais. */
  confirmPasswordChange: (tempToken: string, newPassword: string, confirmPassword: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  /** Mescla campos já salvos no backend (ex.: foto de perfil) sem refazer /auth/me. */
  atualizarUsuario: (parcial: Partial<MeResponse>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeResponse | null>(DEV_BYPASS ? DEV_MOCK_USER : null);
  // Sessão em cookie HttpOnly: o JS não enxerga o token, então a única forma de
  // saber se há sessão é perguntar ao backend (/auth/me; se o access expirou, o
  // interceptor renova pelo cookie de refresh uma vez antes de desistir).
  const [isLoading, setIsLoading] = useState(() => !DEV_BYPASS);

  useEffect(() => {
    if (DEV_BYPASS) return;
    me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    if (DEV_BYPASS) { setUser(DEV_MOCK_USER); return { mfaRequired: false }; }
    const response = await apiLogin(email, password);
    if (response.mfaRequired && response.tempToken) {
      return { mfaRequired: true, tempToken: response.tempToken };
    }
    // RN-SEC-005: perfil exige MFA e ainda não configurou — o backend não emite
    // access_token/refresh_token aqui, só o tempToken de escopo restrito usado
    // por confirmMfaSetup. Não há sessão pra restaurar até o setup ser concluído.
    if (response.mfaSetupRequired && response.tempToken) {
      return { mfaRequired: false, mfaSetupRequired: true, tempToken: response.tempToken };
    }
    // GATE HR: idem — sem tokens finais até confirmPasswordChange.
    if (response.passwordChangeRequired && response.tempToken) {
      return { mfaRequired: false, passwordChangeRequired: true, tempToken: response.tempToken };
    }
    // Tokens chegaram em cookies HttpOnly (o corpo não os traz).
    const profile = await me();
    setUser(profile);
    return { mfaRequired: false };
  }, []);

  const confirmMfa = useCallback(async (tempToken: string, code: string) => {
    await apiValidateMfa(tempToken, code);
    // Tokens chegaram em cookies HttpOnly (o corpo não os traz).
    const profile = await me();
    setUser(profile);
  }, []);

  const confirmMfaSetup = useCallback(async (tempToken: string, code: string) => {
    await apiMfaVerifySetupToken(tempToken, code);
    // Tokens chegaram em cookies HttpOnly (o corpo não os traz).
    const profile = await me();
    setUser(profile);
  }, []);

  const confirmPasswordChange = useCallback(async (tempToken: string, newPassword: string, confirmPassword: string) => {
    const response = await apiCompletePasswordChange(tempToken, newPassword, confirmPassword);
    if (response.mfaRequired && response.tempToken) {
      return { mfaRequired: true, tempToken: response.tempToken };
    }
    if (response.mfaSetupRequired && response.tempToken) {
      return { mfaRequired: false, mfaSetupRequired: true, tempToken: response.tempToken };
    }
    // Tokens chegaram em cookies HttpOnly (o corpo não os traz).
    const profile = await me();
    setUser(profile);
    return { mfaRequired: false };
  }, []);

  const logout = useCallback(async () => {
    if (DEV_BYPASS) { setUser(null); return; }
    await apiLogout();
    setUser(null);
  }, []);

  const atualizarUsuario = useCallback((parcial: Partial<MeResponse>) => {
    setUser((atual) => (atual ? { ...atual, ...parcial } : atual));
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, confirmMfa, confirmMfaSetup, confirmPasswordChange, logout, atualizarUsuario }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
