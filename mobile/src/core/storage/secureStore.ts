import * as SecureStore from 'expo-secure-store';
import { StorageKey } from './keys';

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
    return SecureStore.getItemAsync('@techdriver:access_token');
  },

  async setToken(token: string): Promise<void> {
    await SecureStore.setItemAsync('@techdriver:access_token', token);
  },

  async setRefreshToken(token: string): Promise<void> {
    await SecureStore.setItemAsync('@techdriver:refresh_token', token);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync('@techdriver:refresh_token');
  },

  async clearAuth(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync('@techdriver:access_token'),
      SecureStore.deleteItemAsync('@techdriver:refresh_token'),
    ]);
  },
};
