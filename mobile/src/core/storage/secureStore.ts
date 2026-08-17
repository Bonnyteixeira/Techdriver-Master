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
};
