// SecureStore (expo-secure-store) só aceita [A-Za-z0-9._-] na chave — "@" e
// ":" fazem toda chamada rejeitar com "Invalid key provided to SecureStore"
// (achado real: quebrava o interceptor do axios, que chama getToken() antes
// de toda requisição, derrubando o app inteiro em silêncio).
export const StorageKeys = {
  ACCESS_TOKEN: 'techdriver.access_token',
  REFRESH_TOKEN: 'techdriver.refresh_token',
  USER: 'techdriver.user',
  ONBOARDING_DONE: 'techdriver.onboarding_done',
  SELECTED_CITY: 'techdriver.selected_city',
  BIOMETRICS_ENABLED: 'techdriver.biometrics_enabled',
  LANGUAGE: 'techdriver.language',
  DEVICE_ID: 'techdriver.device_id',
  THEME: 'techdriver.theme',
  // Controla se o modal de ativação de biometria já foi mostrado neste
  // aparelho — não deve repetir a cada login, só na primeira vez de verdade.
  BIOMETRIC_PROMPT_SEEN: 'techdriver.biometric_prompt_seen',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];
