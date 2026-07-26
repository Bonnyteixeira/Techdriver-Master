export const StorageKeys = {
  ACCESS_TOKEN: '@techdriver:access_token',
  REFRESH_TOKEN: '@techdriver:refresh_token',
  USER: '@techdriver:user',
  ONBOARDING_DONE: '@techdriver:onboarding_done',
  SELECTED_CITY: '@techdriver:selected_city',
  BIOMETRICS_ENABLED: '@techdriver:biometrics_enabled',
  LANGUAGE: '@techdriver:language',
  DEVICE_ID: '@techdriver:device_id',
  THEME: '@techdriver:theme',
} as const;

export type StorageKey = (typeof StorageKeys)[keyof typeof StorageKeys];
