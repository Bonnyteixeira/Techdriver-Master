import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

// Achado real (2026-09) — `biometricsSecurityLevel` (Android) tem DEFAULT
// 'weak' na própria lib: sem passar isto, o BiometricPrompt aceita o Face
// Unlock convencional (Class 1, sem profundidade) no mesmo pé de uma digital
// cadastrada (Class 3) — exatamente o biométrico fraco que falhou 2x ao vivo
// no teste real (ver getIconType abaixo). 'strong' força o Android a só
// aceitar biometria robusta (digital, ou rosto com sensor de profundidade
// real); em aparelhos sem nenhuma biometria forte cadastrada, o resultado
// correto é cair pra senha — nunca fingir que o Face Unlock fraco é
// confiável. Nunca aplicado no iOS (a option nem existe lá — Face
// ID/Touch ID já são sempre robustos).
const STRONG_BIOMETRICS_OPTION = Platform.OS === 'android' ? { biometricsSecurityLevel: 'strong' as const } : {};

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
      ...STRONG_BIOMETRICS_OPTION,
    });
    return result.success;
  },

  // Ícone dinâmico da tela biométrica (Face ID/Face Unlock vs Touch ID/Digital).
  //
  // Achado real (2026-09, testado num Samsung real): `supportedAuthenticationTypesAsync()`
  // devolve capacidade de HARDWARE, não o que está de fato cadastrado nem
  // quão confiável é o sensor. A maioria dos Android reporta suportar
  // FACIAL_RECOGNITION mesmo quando o "Face Unlock" é um biométrico fraco
  // (Class 1/Convenience — sem profundidade, falha fácil por luz/ângulo,
  // nunca cobre pagamento/dados sensíveis no Android) rodando ao lado de uma
  // digital cadastrada de verdade (Class 3/Strong). Confirmado ao vivo via
  // `dumpsys face`/`dumpsys fingerprint` no aparelho de teste: a mesma
  // sessão tinha 2 tentativas de rosto FALHAS (wasSuccessful=false,
  // biometricStrength=255=fraco) e a digital funcionando (strength=15=forte)
  // — a ordem antiga (rosto primeiro) empurrava o usuário pro método menos
  // confiável por padrão. No Android, digital primeiro; iOS nunca tem os
  // dois ao mesmo tempo (Face ID e Touch ID são mutuamente exclusivos por
  // aparelho), então a prioridade ali é inofensiva e fica como estava.
  async getIconType(): Promise<BiometricIconType> {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    if (Platform.OS === 'ios') {
      if (hasFace) return 'face';
      if (hasFingerprint) return 'fingerprint';
      return 'face';
    }
    if (hasFingerprint) return 'fingerprint';
    if (hasFace) return 'face';
    return 'fingerprint';
  },
};
