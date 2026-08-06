import Constants from 'expo-constants';

type AppEnv = 'development' | 'staging' | 'production';

// Em dev, um IP de backend fixo em .env (ex.: localhost:3001) só funciona no
// exato dispositivo/rede em que foi escrito, e por USB exige um `adb reverse`
// à parte pra porta 3001 — que cai a cada reconexão e só é reaplicado
// automaticamente quando o Metro sobe via `npm run start`/`android` (não
// via `npx expo start` direto, `--localhost`, IDE, etc.). Em vez de tentar
// cobrir cada forma de iniciar o Expo, o app fala com o backend através do
// próprio Metro (`/backend-proxy`, ver metro.config.js) — a porta do Metro
// já é a única que o Expo garante acessível ao device em qualquer cenário
// (USB ou LAN), então basta reaproveitar `hostUri`, o endereço que o próprio
// Metro usa pra entregar o bundle a este dispositivo. Só entra em jogo
// quando EXPO_PUBLIC_API_URL não foi setado explicitamente (builds de
// produção sempre definem a URL real do backend, sem Metro no meio).
function resolveDevApiUrl(): string | null {
  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) return null;
  return `http://${hostUri}/backend-proxy/api/v1`;
}

const isDev = (process.env.EXPO_PUBLIC_APP_ENV ?? 'development') !== 'production';

export const Env = {
  // Backend real usa app.setGlobalPrefix('api/v1') (ver backend/src/main.ts) —
  // faltava o segmento /api aqui, então toda chamada real (antes desta
  // integração nunca tinha sido testada contra o backend de verdade) batia
  // em /v1/... ao invés de /api/v1/..., 404 silencioso.
  API_URL: process.env.EXPO_PUBLIC_API_URL || (isDev && resolveDevApiUrl()) || 'https://api.techdriver.com.br/api/v1',
  API_TIMEOUT_MS: Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS ?? 10000),
  MAPS_API_KEY: process.env.EXPO_PUBLIC_MAPS_API_KEY ?? '',
  APP_ENV: (process.env.EXPO_PUBLIC_APP_ENV ?? 'development') as AppEnv,
  JWT_ISSUER: process.env.EXPO_PUBLIC_JWT_ISSUER ?? 'techdriver',
  CERTIFICATE_HASH: process.env.EXPO_PUBLIC_CERTIFICATE_HASH ?? '',
  IS_DEV: process.env.EXPO_PUBLIC_APP_ENV === 'development',
  IS_PROD: process.env.EXPO_PUBLIC_APP_ENV === 'production',
} as const;
