import api, { TOKEN_KEY, REFRESH_KEY } from "./api";

export interface LoginResponse {
  access_token?: string;
  refresh_token?: string;
  mfaRequired?: boolean;
  tempToken?: string;
  mfaSetupRequired?: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
    tenantId: string | null;
  };
}

export interface MeResponse {
  id: string;
  name: string;
  email: string;
  role: string;
  tenantId: string | null;
  mfaEnabled?: boolean;
}

export interface MfaSetupResponse {
  otpauthUrl: string;
  qrCode: string;
  secret: string;
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const { data } = await api.post("/auth/login", { email, password });
  return data.data as LoginResponse;
}

export async function validateMfa(tempToken: string, code: string): Promise<LoginResponse> {
  const { data } = await api.post("/auth/mfa/validate", { tempToken, code });
  return data.data as LoginResponse;
}

export async function logout(): Promise<void> {
  try {
    await api.post("/auth/logout");
  } finally {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
  }
}

export async function me(): Promise<MeResponse> {
  const { data } = await api.get("/auth/me");
  return data.data as MeResponse;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await api.patch("/auth/change-password", { currentPassword, newPassword });
}

export async function setupMfa(): Promise<MfaSetupResponse> {
  const { data } = await api.post("/auth/mfa/setup");
  return data.data as MfaSetupResponse;
}

export async function verifySetupMfa(code: string): Promise<void> {
  await api.post("/auth/mfa/verify-setup", { code });
}

export async function disableMfa(password: string): Promise<void> {
  await api.post("/auth/mfa/disable", { password });
}
