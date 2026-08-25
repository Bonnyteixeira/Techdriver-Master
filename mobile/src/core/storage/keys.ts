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
  // Central de Segurança — "Permanecer Conectado" (padrão: ativado) e
  // "Bloqueio Automático" (minutos de inatividade; '0' = Nunca). Preferências
  // só deste aparelho, não sincronizam com o backend (BR-SEC-012 trata da
  // sessão/senha/MFA, que são de conta — estas duas são hábito de uso local).
  REMEMBER_ME: 'techdriver.remember_me',
  AUTO_LOCK_MINUTES: 'techdriver.auto_lock_minutes',
  // Tela Forma de Pagamento (passageiro) — pede confirmação biométrica
  // (Face ID/Touch ID/Digital) antes de finalizar o pagamento de uma
  // corrida. Preferência local, mesmo espírito de REMEMBER_ME/
  // AUTO_LOCK_MINUTES: não depende de BIOMETRICS_ENABLED (login), o
  // aparelho pode ter Face ID/Touch ID mesmo sem login biométrico ativado.
  CONFIRM_PAYMENT_WITH_BIOMETRICS: 'techdriver.confirm_payment_with_biometrics',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];
