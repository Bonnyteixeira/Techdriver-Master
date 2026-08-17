import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type BiometricIconType = 'face' | 'fingerprint';

export const biometrics = {
  async isAvailable(): Promise<boolean> {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return compatible && enrolled;
  },

  async getSupportedTypes(): Promise<LocalAuthentication.AuthenticationType[]> {
    return LocalAuthentication.supportedAuthenticationTypesAsync();
  },

  async authenticate(promptMessage = 'Confirme sua identidade'): Promise<boolean> {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Usar senha',
      cancelLabel: 'Cancelar',
    });
    return result.success;
  },

  // Ícone dinâmico da tela biométrica (Face ID/Face Unlock vs Touch ID/Digital)
  // — FACIAL_RECOGNITION tem prioridade quando o aparelho suporta os dois
  // (caso comum em Android recentes), já que costuma ser o método padrão.
  async getIconType(): Promise<BiometricIconType> {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'face';
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'fingerprint';
    return Platform.OS === 'ios' ? 'face' : 'fingerprint';
  },
};
