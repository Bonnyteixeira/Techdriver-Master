import * as SecureStore from 'expo-secure-store';
import { StorageKey, StorageKeys } from './keys';

export const secureStorage = {
  async get(key: StorageKey): Promise<string | null> {
    return SecureStore.getItemAsync(key);
  },

  async set(key: StorageKey, value: string): Promise<void> {
    await SecureStore.setItemAsync(key, value);
  },

  async remove(key: StorageKey): Promise<void> {
    await SecureStore.deleteItemAsync(key);
  },

  async getToken(): Promise<string | null> {
    return SecureStore.getItemAsync('techdriver.access_token');
  },

  async setToken(token: string): Promise<void> {
    await SecureStore.setItemAsync('techdriver.access_token', token);
  },

  async setRefreshToken(token: string): Promise<void> {
    await SecureStore.setItemAsync('techdriver.refresh_token', token);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync('techdriver.refresh_token');
  },

  async clearAuth(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync('techdriver.access_token'),
      SecureStore.deleteItemAsync('techdriver.refresh_token'),
    ]);
  },

  async getBiometricsEnabled(): Promise<boolean> {
    return (await SecureStore.getItemAsync(StorageKeys.BIOMETRICS_ENABLED)) === 'true';
  },

  async setBiometricsEnabled(enabled: boolean): Promise<void> {
    if (enabled) {
      await SecureStore.setItemAsync(StorageKeys.BIOMETRICS_ENABLED, 'true');
    } else {
      await SecureStore.deleteItemAsync(StorageKeys.BIOMETRICS_ENABLED);
    }
  },

  // Credencial do login biométrico da tela de Login. `requireAuthentication`
  // amarra o segredo à biometria no Keystore (Android) / Keychain (iOS): o
  // sistema exibe o prompt e só entrega o valor com digital/rosto confirmado.
  // No Android a gravação também pede a biometria (a chave de cifra exige
  // autenticação nos dois sentidos).
  async setBiometricLoginCredential(userId: string, secret: string): Promise<void> {
    await SecureStore.setItemAsync(StorageKeys.BIOMETRIC_LOGIN_SECRET, secret, {
      requireAuthentication: true,
      authenticationPrompt: 'Confirme para ativar o login biométrico',
    });
    await SecureStore.setItemAsync(StorageKeys.BIOMETRIC_LOGIN_USER_ID, userId);
  },

  async getBiometricLoginUserId(): Promise<string | null> {
    return SecureStore.getItemAsync(StorageKeys.BIOMETRIC_LOGIN_USER_ID);
  },

  // Abre o prompt biométrico do sistema. null = sem credencial; lança se o
  // usuário cancelar ou se a chave foi invalidada (nova digital cadastrada).
  async readBiometricLoginSecret(promptMessage: string): Promise<string | null> {
    return SecureStore.getItemAsync(StorageKeys.BIOMETRIC_LOGIN_SECRET, {
      requireAuthentication: true,
      authenticationPrompt: promptMessage,
    });
  },

  async clearBiometricLoginCredential(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(StorageKeys.BIOMETRIC_LOGIN_SECRET),
      SecureStore.deleteItemAsync(StorageKeys.BIOMETRIC_LOGIN_USER_ID),
    ]);
  },

  async getDeviceId(): Promise<string | null> {
    return SecureStore.getItemAsync(StorageKeys.DEVICE_ID);
  },

  async setDeviceId(id: string): Promise<void> {
    await SecureStore.setItemAsync(StorageKeys.DEVICE_ID, id);
  },

  async getBiometricPromptSeen(): Promise<boolean> {
    return (await SecureStore.getItemAsync(StorageKeys.BIOMETRIC_PROMPT_SEEN)) === 'true';
  },

  async setBiometricPromptSeen(): Promise<void> {
    await SecureStore.setItemAsync(StorageKeys.BIOMETRIC_PROMPT_SEEN, 'true');
  },

  // Tocou em "Entrar com digital" no login sem ter a digital ativada neste
  // aparelho: a oferta de ativação volta a aparecer depois do próximo login
  // com senha, mesmo que antes tenha sido recusada.
  async clearBiometricPromptSeen(): Promise<void> {
    await SecureStore.deleteItemAsync(StorageKeys.BIOMETRIC_PROMPT_SEEN);
  },

  // "Permanecer Conectado" — padrão true (comportamento de sempre); só
  // grava algo quando o motorista desativa, pra não escrever no boot de
  // todo mundo que nunca mexeu na tela de Segurança.
  async getRememberMe(): Promise<boolean> {
    const raw = await SecureStore.getItemAsync(StorageKeys.REMEMBER_ME);
    return raw !== 'false';
  },

  async setRememberMe(enabled: boolean): Promise<void> {
    if (enabled) await SecureStore.deleteItemAsync(StorageKeys.REMEMBER_ME);
    else await SecureStore.setItemAsync(StorageKeys.REMEMBER_ME, 'false');
  },

  // "Bloqueio Automático" — minutos de inatividade em background antes de
  // exigir reautenticação; 0 = Nunca (padrão).
  async getAutoLockMinutes(): Promise<number> {
    const raw = await SecureStore.getItemAsync(StorageKeys.AUTO_LOCK_MINUTES);
    const n = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(n) ? n : 0;
  },

  async setAutoLockMinutes(minutes: number): Promise<void> {
    await SecureStore.setItemAsync(StorageKeys.AUTO_LOCK_MINUTES, String(minutes));
  },

  // "Confirmar pagamento com biometria" (Tela Forma de Pagamento) — padrão
  // false (só passa a exigir depois que o passageiro ativa explicitamente).
  async getConfirmPaymentWithBiometrics(): Promise<boolean> {
    return (await SecureStore.getItemAsync(StorageKeys.CONFIRM_PAYMENT_WITH_BIOMETRICS)) === 'true';
  },

  async setConfirmPaymentWithBiometrics(enabled: boolean): Promise<void> {
    if (enabled) await SecureStore.setItemAsync(StorageKeys.CONFIRM_PAYMENT_WITH_BIOMETRICS, 'true');
    else await SecureStore.deleteItemAsync(StorageKeys.CONFIRM_PAYMENT_WITH_BIOMETRICS);
  },
};
