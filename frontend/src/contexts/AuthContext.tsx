import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { TOKEN_KEY, REFRESH_KEY } from "../services/api";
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
  confirmPasswordChange: (tempToken: string, newPassword: string, confirmPassword: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeResponse | null>(DEV_BYPASS ? DEV_MOCK_USER : null);
  // Só há sessão a restaurar se existir token salvo — sem token o app já nasce
  // "carregado" (antes: nascia carregando e um effect desligava no mesmo tick).
  const [isLoading, setIsLoading] = useState(() => !DEV_BYPASS && !!localStorage.getItem(TOKEN_KEY));

  // On mount, try to restore session from localStorage (skipped in dev bypass mode)
  useEffect(() => {
    if (DEV_BYPASS) return;

    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    me()
      .then(setUser)
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
      })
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
    localStorage.setItem(TOKEN_KEY, response.access_token!);
    localStorage.setItem(REFRESH_KEY, response.refresh_token!);
    const profile = await me();
    setUser(profile);
    return { mfaRequired: false };
  }, []);

  const confirmMfa = useCallback(async (tempToken: string, code: string) => {
    const response = await apiValidateMfa(tempToken, code);
    localStorage.setItem(TOKEN_KEY, response.access_token!);
    localStorage.setItem(REFRESH_KEY, response.refresh_token!);
    const profile = await me();
    setUser(profile);
  }, []);

  const confirmMfaSetup = useCallback(async (tempToken: string, code: string) => {
    const response = await apiMfaVerifySetupToken(tempToken, code);
    localStorage.setItem(TOKEN_KEY, response.access_token!);
    localStorage.setItem(REFRESH_KEY, response.refresh_token!);
    const profile = await me();
    setUser(profile);
  }, []);

  const confirmPasswordChange = useCallback(async (tempToken: string, newPassword: string, confirmPassword: string) => {
    const response = await apiCompletePasswordChange(tempToken, newPassword, confirmPassword);
    localStorage.setItem(TOKEN_KEY, response.access_token!);
    localStorage.setItem(REFRESH_KEY, response.refresh_token!);
    const profile = await me();
    setUser(profile);
  }, []);

  const logout = useCallback(async () => {
    if (DEV_BYPASS) { setUser(null); return; }
    await apiLogout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, confirmMfa, confirmMfaSetup, confirmPasswordChange, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
