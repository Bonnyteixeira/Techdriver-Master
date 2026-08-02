type AppEnv = 'development' | 'staging' | 'production';

export const Env = {
  // Backend real usa app.setGlobalPrefix('api/v1') (ver backend/src/main.ts) —
  // faltava o segmento /api aqui, então toda chamada real (antes desta
  // integração nunca tinha sido testada contra o backend de verdade) batia
  // em /v1/... ao invés de /api/v1/..., 404 silencioso.
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'https://api.techdriver.com.br/api/v1',
  API_TIMEOUT_MS: Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS ?? 10000),
  MAPS_API_KEY: process.env.EXPO_PUBLIC_MAPS_API_KEY ?? '',
  APP_ENV: (process.env.EXPO_PUBLIC_APP_ENV ?? 'development') as AppEnv,
  JWT_ISSUER: process.env.EXPO_PUBLIC_JWT_ISSUER ?? 'techdriver',
  CERTIFICATE_HASH: process.env.EXPO_PUBLIC_CERTIFICATE_HASH ?? '',
  IS_DEV: process.env.EXPO_PUBLIC_APP_ENV === 'development',
  IS_PROD: process.env.EXPO_PUBLIC_APP_ENV === 'production',
} as const;
