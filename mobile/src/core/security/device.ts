import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { secureStorage } from '@core/storage/secureStore';

function generateUuid(): string {
  // expo-crypto não está nas deps do projeto — gerador simples o suficiente
  // pra um identificador de instalação (não é usado como segredo criptográfico,
  // só pra saber "é o mesmo aparelho de antes" no login biométrico).
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const device = {
  getInfo() {
    return {
      brand: Device.brand,
      modelName: Device.modelName,
      osName: Device.osName,
      osVersion: Device.osVersion,
      platform: Platform.OS,
      isDevice: Device.isDevice,
    };
  },

  isPhysicalDevice(): boolean {
    return Device.isDevice;
  },

  isRooted(): boolean {
    // Expo Device does not provide this natively; integrate a native module if required
    return false;
  },

  // Identificador estável por instalação do app, usado pelo login biométrico
  // para "registrar o dispositivo" (enable) e detectar troca de aparelho
  // (BR-BIO-007) — gerado uma única vez e persistido no SecureStore.
  async getOrCreateDeviceId(): Promise<string> {
    const existing = await secureStorage.getDeviceId();
    if (existing) return existing;
    const id = generateUuid();
    await secureStorage.setDeviceId(id);
    return id;
  },
};
