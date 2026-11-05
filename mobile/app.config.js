// Convertido de app.json pra permitir injetar a chave do Google Maps a
// partir da mesma variável de ambiente já usada no lado JS (env.ts) — uma
// única fonte de verdade em EXPO_PUBLIC_MAPS_API_KEY, sem precisar editar
// config nenhuma quando a chave real chegar (só o .env).
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_MAPS_API_KEY ?? '';

// Certificate pinning real (iOS) — achado de auditoria de segurança: antes disto,
// Env.CERTIFICATE_HASH (env.ts) era declarado mas nunca lido em código nenhum, então
// a única proteção de transporte era a validação padrão de TLS via CA do sistema.
// Diferente do Android (android/ é mantido à mão, prebuild pulado — ver comentário
// mais abaixo e [[eas-build-mobile-prebuild-easignore]]), o prebuild do iOS RODA de
// verdade neste projeto (não existe ios/ commitado), então dá pra usar o mecanismo
// nativo do próprio Expo config (`ios.infoPlist`, já usado abaixo pra UIBackgroundModes)
// sem precisar de plugin/dependência nenhuma: `NSAppTransportSecurity.NSPinnedDomains`
// é a API oficial da Apple (ATS pinning, TN3151) desde iOS 14, materializada no
// Info.plist gerado pelo prebuild.
//
// Fonte única dos pins: config/api-pins.json, gerado junto com o <pin-set> do
// Android por `node scripts/pinning/pins.mjs aplicar` a partir da cadeia REAL
// servida pelo domínio (CA intermediária + raiz + raiz de backup — nunca a folha,
// que o Caddy troca a cada renovação Let's Encrypt). Enquanto o arquivo tiver os
// placeholders, o build de produção é BLOQUEADO pelo hook eas-build-pre-install
// (`pins.mjs checar-build`, TD_EXIGIR_PINS_REAIS=1 no profile production).
// Passo a passo: mobile/docs/BUILD_PRODUCAO.md.
const API_PINS = require('./config/api-pins.json');
const API_PINNED_DOMAIN = API_PINS.dominio;

// Central de Som de Notificação (BR-SOUND-003) — mesmos 10 ids de
// mobile/src/modules/driver/sounds/soundLibrary.ts. Empacota os sons como
// som nativo de push no iOS via este plugin (prebuild roda de verdade lá,
// não existe ios/ commitado no repo). No Android é inerte: android/ já
// existe commitado e o prebuild é pulado (ver
// [[eas-build-mobile-prebuild-easignore]]) — por isso os mesmos .wav também
// são copiados à mão pra android/app/src/main/res/raw/ (ver
// mobile/scripts/generate-notification-sounds.js) e referenciados por nome
// de canal em usePushNotifications.ts.
const NOTIFICATION_SOUND_IDS = [
  'classic_ring', 'digital_ring', 'modern_bell', 'crystal', 'pulse_ring',
  'dynamic_tone', 'premium_bell', 'smart_alert', 'classic_digital', 'priority_ring',
];
const NOTIFICATION_SOUND_FILES = NOTIFICATION_SOUND_IDS.map((id) => `./assets/sounds/${id}.wav`);

module.exports = {
  expo: {
    name: 'TechDriver-Mobile',
    slug: 'TechDriver-Mobile',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    // Marca TechDriver (pin + volante, mesma geometria/cor de
    // shared/components/TechDriverLogo/TechDriverLogo.tsx) gerada como PNG
    // estático em ./assets — antes deste ajuste o app usava o ícone/splash
    // padrão do Expo (achado real da auditoria de produção).
    icon: './assets/icon.png',
    splash: {
      backgroundColor: '#080E1A',
    },
    plugins: [
      'expo-secure-store',
      'expo-audio',
      'expo-asset',
      [
        'expo-splash-screen',
        {
          backgroundColor: '#080E1A',
          // Tela de Abertura real do app (mesma arte usada no SplashScreen
          // JS via lightAssets.ts) — cover pra preencher a tela toda antes
          // do JS carregar, não o ícone de marca isolado.
          image: './assets/splash.png',
          resizeMode: 'cover',
        },
      ],
      // P0-17 / RN-072 — GPS do motorista em segundo plano enquanto Online
      // (TaskManager + foreground service no Android, ver
      // src/modules/driver/services/gpsSegundoPlano.ts). No Android o manifest
      // versionado foi ajustado à mão com o mesmo resultado deste plugin
      // (permissões + service do expo-location) — android/ não passa por prebuild.
      [
        'expo-location',
        {
          locationWhenInUsePermission: 'O TechDriver usa sua localização pra te mostrar no mapa durante a corrida e detectar sua chegada ao local de embarque.',
          locationAlwaysAndWhenInUsePermission: 'Enquanto você está online como motorista, o TechDriver usa sua localização mesmo com o app em segundo plano para te oferecer corridas próximas e mostrar ao passageiro onde você está.',
          isAndroidBackgroundLocationEnabled: true,
          isAndroidForegroundServiceEnabled: true,
        },
      ],
      'expo-task-manager',
      // Reconstrução da Central de Notificações (app motorista) — cor usada
      // pela bandeja Android (heads-up + tela bloqueada); o canal/som real é
      // configurado em runtime (usePushNotifications.ts, setNotificationChannelAsync).
      // `icon`: Android exige silhueta lisa (só alfa, sem cor) — a marca
      // TechDriver em branco, gerada junto com os outros assets em ./assets.
      [
        'expo-notifications',
        {
          icon: './assets/notification-icon.png',
          color: '#00D1B2',
          sounds: NOTIFICATION_SOUND_FILES,
        },
      ],
      // Login biométrico (Central de Segurança) — sem isto o iOS recusa
      // NSFaceIDUsageDescription ausente e o Face ID falha em runtime (a
      // Apple exige essa string; Face ID/Touch ID no Android não precisa de
      // permissão declarada à parte, já funcionava sem isto).
      [
        'expo-local-authentication',
        {
          faceIDPermission: 'O TechDriver usa Face ID para agilizar o seu login, sem precisar digitar a senha toda vez.',
        },
      ],
      // Pré-visualização de câmera ao vivo na tela de ativação de biometria
      // (BiometricScanScreen) — só mostra o rosto do motorista com a moldura
      // por cima, puramente visual. A autenticação de verdade continua 100%
      // do Face ID/biometria do sistema (expo-local-authentication acima);
      // a câmera nunca é usada para validar identidade nem envia nada ao backend.
      [
        'expo-camera',
        {
          cameraPermission: 'O TechDriver usa a câmera só para mostrar seu rosto na tela ao ativar o reconhecimento facial. A validação em si é sempre feita pelo Face ID do seu aparelho.',
        },
      ],
      // P0-01 / CAP-10 — cadastro do cartão no SDK do Stripe (PaymentSheet
      // com SetupIntent); a chave pública vem do servidor em runtime
      // (initStripe), nunca do build. Sem Google Pay/Apple Pay por ora:
      // `enableGooglePay: false` não acrescenta nada ao AndroidManifest e,
      // sem `merchantIdentifier`, o iOS não ganha entitlement de Apple Pay.
      ['@stripe/stripe-react-native', { enableGooglePay: false }],
    ],
    ios: {
      supportsTablet: true,
      // Obrigatório para build iOS no EAS (não existia) — mesmo id do Android.
      bundleIdentifier: 'com.techdrivermobile',
      config: {
        googleMapsApiKey: GOOGLE_MAPS_API_KEY,
      },
      // Push em background/tela bloqueada (Cenários 2/3) exige esse
      // background mode — sem ele o iOS só entrega em foreground.
      infoPlist: {
        // 'location' — P0-17: GPS do motorista online com o app em segundo plano.
        UIBackgroundModes: ['remote-notification', 'location'],
        // Barra de status escondida já na tela de lançamento (antes do JS,
        // que a esconde de novo em App.tsx) — mesmo motivo do tema Android.
        UIStatusBarHidden: true,
        UIViewControllerBasedStatusBarAppearance: false,
        // Certificate pinning real do domínio da API própria — ver comentário de
        // API_PINNED_DOMAIN acima (pins em config/api-pins.json).
        NSAppTransportSecurity: {
          NSPinnedDomains: {
            [API_PINNED_DOMAIN]: {
              NSIncludesSubdomains: true,
              NSPinnedCAIdentities: API_PINS.pins.map((pin) => ({ 'SPKI-SHA256-BASE64': pin.spki })),
            },
          },
        },
      },
    },
    android: {
      predictiveBackGestureEnabled: false,
      // T-07 — sem backup do Android (mesmo valor do AndroidManifest versionado;
      // aqui só para um prebuild futuro não voltar ao padrão 'true' do Expo).
      allowBackup: false,
      adaptiveIcon: {
        backgroundColor: '#080E1A',
        foregroundImage: './assets/adaptive-icon.png',
      },
      // Precisa bater com o `applicationId`/`namespace` já gerados em
      // android/app/build.gradle (projeto nativo já existente, checado no
      // git) — achado real: este valor estava divergente
      // ('com.anonymous.TechDriverMobile'), o que faria o Firebase Console
      // registrar o app sob um pacote que o APK de verdade nunca usa,
      // gerando "No matching client found for package name" mesmo com o
      // google-services.json correto.
      package: 'com.techdrivermobile',
      // NOTA: este `googleMaps.apiKey` só teria efeito se o `expo prebuild` rodasse
      // de verdade para Android — e ele é pulado aqui (android/ é mantido à mão, ver
      // comentário do googleServicesFile logo abaixo e
      // [[eas-build-mobile-prebuild-easignore]]). Ou seja, este valor é efetivamente
      // inerte para o build Android real; a chave que o APK de fato usa vem de
      // local.properties (MAPS_API_KEY) → android/app/build.gradle
      // (manifestPlaceholders) → android/app/src/main/AndroidManifest.xml
      // (${MAPS_API_KEY}) — ver mobile/local.properties.example. Mantido aqui só para
      // não deixar a chave de produção fora do JS caso alguém volte a rodar prebuild
      // completo (ex.: se o android/ nativo for descartado e regenerado no futuro).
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
    web: {
      favicon: './assets/favicon.png',
    },
    // Vincula este projeto ao projeto EAS criado em
    // https://expo.dev/accounts/bonnyteixeira/projects/TechDriver-Mobile —
    // config dinâmica (app.config.js) exige isso manual, o `eas build` não
    // escreve aqui sozinho (achado real do primeiro `eas build`).
    extra: {
      eas: {
        projectId: '5aad544d-77a0-4698-b7ef-a8578102460d',
      },
    },
  },
};
