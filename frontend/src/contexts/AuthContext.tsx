import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { TOKEN_KEY, REFRESH_KEY } from "../services/api";
import { login as apiLogin, logout as apiLogout, validateMfa as apiValidateMfa, me, MeResponse } from "../services/auth.service";

export interface LoginResult {
  mfaRequired: boolean;
  tempToken?: string;
  mfaSetupRequired?: boolean;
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
  mfaSetupRequired: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  confirmMfa: (tempToken: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<MeResponse | null>(DEV_BYPASS ? DEV_MOCK_USER : null);
  const [isLoading, setIsLoading] = useState(!DEV_BYPASS);
  const [mfaSetupRequired, setMfaSetupRequired] = useState(false);

  // On mount, try to restore session from localStorage (skipped in dev bypass mode)
  useEffect(() => {
    if (DEV_BYPASS) return;

    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setIsLoading(false);
      return;
    }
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
    localStorage.setItem(TOKEN_KEY, response.access_token!);
    localStorage.setItem(REFRESH_KEY, response.refresh_token!);
    if (response.mfaSetupRequired) setMfaSetupRequired(true);
    const profile = await me();
    setUser(profile);
    return { mfaRequired: false, mfaSetupRequired: !!response.mfaSetupRequired };
  }, []);

  const confirmMfa = useCallback(async (tempToken: string, code: string) => {
    const response = await apiValidateMfa(tempToken, code);
    localStorage.setItem(TOKEN_KEY, response.access_token!);
    localStorage.setItem(REFRESH_KEY, response.refresh_token!);
    if (response.mfaSetupRequired) setMfaSetupRequired(true);
    const profile = await me();
    setUser(profile);
  }, []);

  const logout = useCallback(async () => {
    if (DEV_BYPASS) { setUser(null); return; }
    await apiLogout();
    setUser(null);
    setMfaSetupRequired(false);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, mfaSetupRequired, login, confirmMfa, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
