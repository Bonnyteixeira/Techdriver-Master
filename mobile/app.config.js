// Convertido de app.json pra permitir injetar a chave do Google Maps a
// partir da mesma variável de ambiente já usada no lado JS (env.ts) — uma
// única fonte de verdade em EXPO_PUBLIC_MAPS_API_KEY, sem precisar editar
// config nenhuma quando a chave real chegar (só o .env).
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_MAPS_API_KEY ?? '';

module.exports = {
  expo: {
    name: 'TechDriver-Mobile',
    slug: 'TechDriver-Mobile',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    splash: {
      backgroundColor: '#080E1A',
    },
    plugins: [
      'expo-secure-store',
      'expo-audio',
      [
        'expo-splash-screen',
        {
          backgroundColor: '#080E1A',
        },
      ],
      // Card 02 — Corrida Aceita. Só foreground (app aberto) — nenhum modo
      // "always"/background configurado, por escopo desta etapa (ver
      // driverLocation.service.ts).
      [
        'expo-location',
        {
          locationWhenInUsePermission: 'O TechDriver usa sua localização pra te mostrar no mapa durante a corrida e detectar sua chegada ao local de embarque.',
        },
      ],
    ],
    ios: {
      supportsTablet: true,
      config: {
        googleMapsApiKey: GOOGLE_MAPS_API_KEY,
      },
    },
    android: {
      predictiveBackGestureEnabled: false,
      adaptiveIcon: {
        backgroundColor: '#080E1A',
      },
      package: 'com.anonymous.TechDriverMobile',
      config: {
        googleMaps: {
          apiKey: GOOGLE_MAPS_API_KEY,
        },
      },
    },
  },
};
