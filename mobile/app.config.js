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
      // Reconstrução da Central de Notificações (app motorista) — cor usada
      // pela bandeja Android (heads-up + tela bloqueada); o canal/som real é
      // configurado em runtime (usePushNotifications.ts, setNotificationChannelAsync).
      // Sem `icon`: o projeto ainda não tem um ícone dedicado de notificação
      // em src/assets — apontar pra um arquivo inexistente quebraria o
      // prebuild; o plugin usa o ícone padrão do app enquanto isso.
      [
        'expo-notifications',
        {
          color: '#00D1B2',
        },
      ],
    ],
    ios: {
      supportsTablet: true,
      config: {
        googleMapsApiKey: GOOGLE_MAPS_API_KEY,
      },
      // Push em background/tela bloqueada (Cenários 2/3) exige esse
      // background mode — sem ele o iOS só entrega em foreground.
      infoPlist: {
        UIBackgroundModes: ['remote-notification'],
      },
    },
    android: {
      predictiveBackGestureEnabled: false,
      adaptiveIcon: {
        backgroundColor: '#080E1A',
      },
      // Precisa bater com o `applicationId`/`namespace` já gerados em
      // android/app/build.gradle (projeto nativo já existente, checado no
      // git) — achado real: este valor estava divergente
      // ('com.anonymous.TechDriverMobile'), o que faria o Firebase Console
      // registrar o app sob um pacote que o APK de verdade nunca usa,
      // gerando "No matching client found for package name" mesmo com o
      // google-services.json correto.
      package: 'com.techdrivermobile',
      config: {
        googleMaps: {
          apiKey: GOOGLE_MAPS_API_KEY,
        },
      },
      // Credencial real do Firebase (mesmo projeto configurado como escopo
      // global/Matriz em Plataforma & Integrações → backend/src/notifications/fcm.service.ts)
      // precisa ser colocada aqui pela operação — não é algo que dá pra gerar
      // neste repositório. Sem o arquivo, o build nativo falha (build-time,
      // não afeta `expo start`/dev client sem push).
      googleServicesFile: './google-services.json',
    },
  },
};
