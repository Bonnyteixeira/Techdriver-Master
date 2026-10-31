import api, { limparTokensLegados } from "./api";

export interface LoginResponse {
  access_token?: string;
  refresh_token?: string;
  mfaRequired?: boolean;
  tempToken?: string;
  mfaSetupRequired?: boolean;
  /** GATE HR — "Forçar Troca de Senha no Primeiro Acesso" (Configurações do
   * tenant). Igual a mfaSetupRequired: nenhum token final foi emitido ainda,
   * use `completePasswordChange` com o `tempToken` pra trocar a senha e
   * receber os tokens de verdade. */
  passwordChangeRequired?: boolean;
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
  /** Snapshot de permissões do próprio usuário (RH/AdminCargo) — não confundir com tenantEnabledModules. */
  permissoes?: Record<string, { habilitado: boolean; itens: Record<string, boolean> }> | null;
  /** Módulos habilitados para o tenant (wizard de franquias) — ausente para MASTER_ADMIN/SUPER_ADMIN (sem tenantId, bypass global). Usado pela Sidebar pra não oferecer links que o backend vai rejeitar com 403. */
  tenantEnabledModules?: Record<string, { habilitado: boolean; itens: Record<string, boolean> }> | null;
  /** Tipo da operação do usuário — "Minha Marca" é exclusiva de WHITE_LABEL. Ausente para a Matriz. */
  tenantType?: "PROPRIA" | "FRANQUIA" | "WHITE_LABEL" | null;
  /** Quando a foto de perfil mudou pela última vez — null/ausente = sem foto (o card mostra as iniciais). */
  avatarAtualizadoEm?: string | null;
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

// RN-SEC-005: setup obrigatório de MFA (perfil exige e ainda não configurou).
// Usa o tempToken retornado por login() em vez de um access_token — nenhum
// token final existe ainda nesse ponto, por isso não usa o cliente `api`
// autenticado normal, e sim endpoints dedicados que aceitam o tempToken no
// corpo (diferente de /auth/mfa/setup e /auth/mfa/verify-setup, que exigem
// sessão já autenticada e servem pra reconfigurar o MFA de quem já entrou).
export async function mfaSetupStart(tempToken: string): Promise<MfaSetupResponse> {
  const { data } = await api.post("/auth/mfa/setup-token", { tempToken });
  return data.data as MfaSetupResponse;
}

export async function mfaVerifySetupToken(tempToken: string, code: string): Promise<LoginResponse> {
  const { data } = await api.post("/auth/mfa/verify-setup-token", { tempToken, code });
  return data.data as LoginResponse;
}

// GATE HR — espelha mfaVerifySetupToken: troca de senha obrigatória no
// primeiro acesso (Configurações > Segurança > "Forçar Troca de Senha").
export async function completePasswordChange(tempToken: string, newPassword: string, confirmPassword: string): Promise<LoginResponse> {
  const { data } = await api.post("/auth/complete-password-change", { tempToken, newPassword, confirmPassword });
  return data.data as LoginResponse;
}

export async function logout(): Promise<void> {
  try {
    await api.post("/auth/logout");
  } finally {
    // O backend apaga os cookies HttpOnly; aqui só sobra limpar resquício do modelo antigo.
    limparTokensLegados();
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

export async function disableMfa(password: string, code: string): Promise<void> {
  await api.post("/auth/mfa/disable", { password, code });
}
