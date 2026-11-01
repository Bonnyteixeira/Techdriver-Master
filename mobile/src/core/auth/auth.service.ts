import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { secureStorage } from '@core/storage/secureStore';
import { AuthTokens, LoginPayload, AuthUser, LoginStep } from './auth.types';

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface AccessHistoryEvent {
  id: string;
  action: string;
  ip: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ConnectedDevice {
  deviceId: string;
  deviceModel: string | null;
  platform: string | null;
  lastAccessAt: string;
  isCurrentBiometricDevice: boolean;
}

export interface MfaSetupData {
  otpauthUrl: string;
  qrCode: string;
  secret: string;
}

// Backend devolve o usuário com role em maiúsculas (Role.DRIVER = "DRIVER",
// mesmo enum de backend/src/roles/roles.enum.ts) — o app inteiro usa
// minúsculas como convenção interna (USER_ROLE em core/config/constants.ts,
// AppNavigator comparando user?.role === 'driver'). Sem essa normalização na
// borda, um motorista de verdade logando caía sempre na Home de passageiro.
function normalizeUser(raw: any): AuthUser {
  return { ...raw, role: String(raw.role).toLowerCase() };
}

// P0-15 — POST /auth/login (e as rotas que continuam o login) nem sempre
// devolvem a sessão: o backend pode pedir antes o código MFA
// ({ mfaRequired, tempToken }), a configuração obrigatória do MFA
// ({ mfaSetupRequired, tempToken }) ou a troca obrigatória de senha
// ({ passwordChangeRequired, tempToken }). Antes o app lia `access_token`
// direto e gravava `undefined` como token. Só grava sessão quando há tokens
// de verdade; qualquer resposta sem tokens e sem etapa conhecida é erro.
export async function resolveLoginResponse(raw: any): Promise<LoginStep> {
  const data = raw ?? {};
  if (data.passwordChangeRequired && data.tempToken) return { kind: 'password_change', tempToken: data.tempToken };
  if (data.mfaRequired && data.tempToken) return { kind: 'mfa', tempToken: data.tempToken };
  if (data.mfaSetupRequired && data.tempToken) return { kind: 'mfa_setup', tempToken: data.tempToken };
  if (typeof data.access_token !== 'string' || !data.access_token || typeof data.refresh_token !== 'string' || !data.refresh_token || !data.user) {
    throw new Error('login_resposta_invalida');
  }
  await secureStorage.setToken(data.access_token);
  await secureStorage.setRefreshToken(data.refresh_token);
  return { kind: 'session', user: normalizeUser(data.user) };
}

export const authService = {
  async login(payload: LoginPayload): Promise<LoginStep> {
    // Achado real em teste: o backend devolve { access_token, refresh_token,
    // user } direto em data.data (snake_case, plano) — não
    // { tokens: { accessToken, refreshToken } } como este código lia antes.
    const { data } = await api.post('/auth/login', payload);
    return resolveLoginResponse(data?.data);
  },

  // Etapas intermediárias do login (P0-15) — cada uma troca o tempToken
  // emitido pelo backend pela próxima etapa ou pela sessão final.
  async validateMfa(tempToken: string, code: string): Promise<LoginStep> {
    const { data } = await api.post(Endpoints.AUTH_MFA_VALIDATE, { tempToken, code });
    return resolveLoginResponse(data?.data);
  },

  async startMfaSetup(tempToken: string): Promise<MfaSetupData> {
    const { data } = await api.post(Endpoints.AUTH_MFA_SETUP_TOKEN, { tempToken });
    return data.data;
  },

  async completeMfaSetup(tempToken: string, code: string): Promise<LoginStep> {
    const { data } = await api.post(Endpoints.AUTH_MFA_VERIFY_SETUP_TOKEN, { tempToken, code });
    return resolveLoginResponse(data?.data);
  },

  async completePasswordChange(tempToken: string, newPassword: string, confirmPassword: string): Promise<LoginStep> {
    const { data } = await api.post(Endpoints.AUTH_COMPLETE_PASSWORD_CHANGE, { tempToken, newPassword, confirmPassword });
    return resolveLoginResponse(data?.data);
  },

  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } finally {
      await secureStorage.clearAuth();
    }
  },

  async refreshToken(): Promise<AuthTokens> {
    const refreshToken = await secureStorage.getRefreshToken();
    const { data } = await api.post('/auth/refresh', { refreshToken });
    const { access_token, refresh_token } = data.data;
    await secureStorage.setToken(access_token);
    await secureStorage.setRefreshToken(refresh_token);
    return { accessToken: access_token, refreshToken: refresh_token, expiresIn: 0 };
  },

  async getMe(): Promise<AuthUser> {
    const { data } = await api.get('/auth/me');
    return normalizeUser(data.data);
  },

  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email });
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await api.post('/auth/reset-password', { token, password });
  },

  // deviceModel/platform só enriquecem o log SIEM exibido em "Dispositivos
  // Conectados" (Central de Segurança) — nunca são exigidos pra ativar a
  // biometria em si.
  //
  // A resposta traz o segredo de aparelho que habilita a digital/rosto na
  // tela de Login depois de "Sair" (quando não há mais sessão pra destravar).
  // Guardá-lo pede a biometria de novo no Android; se o usuário cancelar, a
  // ativação continua valendo para o destravamento de sessão e o segredo é
  // re-emitido no próximo destravamento (ensureBiometricLoginCredential).
  async enableBiometric(deviceId: string, deviceModel?: string, platform?: string): Promise<void> {
    const { data } = await api.patch('/auth/biometric/enable', { deviceId, deviceModel, platform });
    const cred = data?.data;
    if (cred?.userId && cred?.biometricSecret) {
      await secureStorage.setBiometricLoginCredential(cred.userId, cred.biometricSecret).catch(() => {});
    }
  },

  async disableBiometric(): Promise<void> {
    await api.patch('/auth/biometric/disable');
    await secureStorage.clearBiometricLoginCredential().catch(() => {});
  },

  // Contas que ativaram a biometria antes do login pela tela de Login existir
  // (ou que cancelaram o prompt de gravação) não têm o segredo guardado —
  // chamado depois de um destravamento de sessão bem-sucedido.
  async ensureBiometricLoginCredential(deviceId: string): Promise<void> {
    if (await secureStorage.getBiometricLoginUserId()) return;
    await authService.enableBiometric(deviceId);
  },

  async hasBiometricLoginCredential(): Promise<boolean> {
    return !!(await secureStorage.getBiometricLoginUserId().catch(() => null));
  },

  // Login pela digital/rosto na tela de Login. O prompt é o do próprio
  // SecureStore (a leitura do segredo só acontece com a biometria
  // confirmada). Lança 'biometric_unavailable' quando a credencial não serve
  // mais (apagada, invalidada por nova digital, ou recusada pelo backend) —
  // nesses casos ela é descartada e o usuário entra com e-mail e senha.
  async biometricTokenLogin(deviceId: string): Promise<AuthUser> {
    const userId = await secureStorage.getBiometricLoginUserId();
    if (!userId) throw new Error('biometric_unavailable');

    let secret: string | null;
    try {
      secret = await secureStorage.readBiometricLoginSecret('Entre com sua biometria');
    } catch (err: any) {
      // Cancelar o prompt não invalida nada; chave invalidada pelo sistema sim.
      if (/cancel/i.test(String(err?.message ?? err))) throw new Error('biometric_cancelled');
      await secureStorage.clearBiometricLoginCredential().catch(() => {});
      throw new Error('biometric_unavailable');
    }
    if (!secret) {
      await secureStorage.clearBiometricLoginCredential().catch(() => {});
      throw new Error('biometric_unavailable');
    }

    let data: any;
    try {
      ({ data } = await api.post('/auth/biometric/token', { userId, deviceId, secret }));
    } catch (err: any) {
      if (err?.response?.status === 401) {
        await secureStorage.clearBiometricLoginCredential().catch(() => {});
        throw new Error('biometric_unavailable');
      }
      throw err;
    }
    const { access_token, refresh_token, user } = data.data ?? {};
    // Troca de senha obrigatória/MFA: o app não conduz esses passos pela
    // biometria — cai no login por e-mail e senha, como no fluxo normal.
    if (!access_token) throw new Error('biometric_needs_password');
    await secureStorage.setToken(access_token);
    await secureStorage.setRefreshToken(refresh_token);
    return normalizeUser(user);
  },

  // Backend rejeita com 403 (ForbiddenException) tanto pra biometria não
  // ativada quanto pra troca de aparelho (BR-BIO-007) — o chamador
  // (BiometricGateScreen) trata os dois casos do mesmo jeito: exige login
  // tradicional de novo, então não precisa distinguir o motivo aqui.
  async biometricLogin(deviceId: string): Promise<AuthUser> {
    const { data } = await api.post('/auth/biometric/login', { deviceId });
    return normalizeUser(data.data);
  },

  // Central de Segurança — BR-SEC-005: exige a senha atual, já validado no
  // backend (rota já existente, PATCH /auth/change-password).
  async changePassword(payload: ChangePasswordPayload): Promise<void> {
    await api.patch(Endpoints.AUTH_CHANGE_PASSWORD, payload);
  },

  async getMyAccessHistory(page = 1, limit = 20): Promise<{ data: AccessHistoryEvent[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const { data } = await api.get(Endpoints.AUTH_MY_ACCESS_HISTORY, { params: { page, limit } });
    return { data: data.data ?? [], meta: data.meta };
  },

  async getMyDevices(): Promise<ConnectedDevice[]> {
    const { data } = await api.get(Endpoints.AUTH_MY_DEVICES);
    return data.data ?? [];
  },

  async logoutAllDevices(): Promise<void> {
    await api.post(Endpoints.AUTH_LOGOUT_ALL);
  },

  // MFA (TOTP — app autenticador) — self-service, sem passar pelo fluxo
  // obrigatório de login de admin (mfa/setup-token). BR-SEC-011.
  async mfaSetup(): Promise<MfaSetupData> {
    const { data } = await api.post(Endpoints.AUTH_MFA_SETUP);
    return data.data;
  },

  async mfaVerifySetup(code: string): Promise<void> {
    await api.post(Endpoints.AUTH_MFA_VERIFY_SETUP, { code });
  },

  async mfaDisable(password: string): Promise<void> {
    await api.post(Endpoints.AUTH_MFA_DISABLE, { password });
  },

  // Confirmação de Identidade (fallback sem biometria — Excluir Conta e
  // outros fluxos sensíveis). Sem efeito colateral.
  async verifyPassword(password: string): Promise<boolean> {
    const { data } = await api.post(Endpoints.AUTH_VERIFY_PASSWORD, { password });
    return !!data.success;
  },
};
