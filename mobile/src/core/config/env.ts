type AppEnv = 'development' | 'staging' | 'production';

export const Env = {
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'https://api.techdriver.com.br/v1',
  API_TIMEOUT_MS: Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS ?? 10000),
  MAPS_API_KEY: process.env.EXPO_PUBLIC_MAPS_API_KEY ?? '',
  APP_ENV: (process.env.EXPO_PUBLIC_APP_ENV ?? 'development') as AppEnv,
  JWT_ISSUER: process.env.EXPO_PUBLIC_JWT_ISSUER ?? 'techdriver',
  CERTIFICATE_HASH: process.env.EXPO_PUBLIC_CERTIFICATE_HASH ?? '',
  IS_DEV: process.env.EXPO_PUBLIC_APP_ENV === 'development',
  IS_PROD: process.env.EXPO_PUBLIC_APP_ENV === 'production',
} as const;
