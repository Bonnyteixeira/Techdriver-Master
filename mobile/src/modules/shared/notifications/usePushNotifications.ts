import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { connectSocket, getSocket } from '@core/api/socket';
import { navigationRef } from '@navigation/navigationRef';
import { Routes } from '@navigation/routes';
import { notificationsService } from './notifications.service';
import { useAppStore } from '@store/app.store';
import { useAuth } from '@core/auth/AuthContext';
import { NOTIFICATION_SOUNDS } from '@modules/driver/sounds/soundLibrary';
import { rotaDoPushPassageiro } from '@modules/passenger/rides/rideCancelOutcome';

// Cenário 1 (app aberto): mostra alerta + som mesmo em foreground — igual
// apps bancários, que não esperam o usuário minimizar pra ver a notificação.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// BR-SOUND-003/008: Android trava o som de um canal de notificação depois de
// criado (não existe "update" de `sound` num canal existente) — por isso a
// única forma de o motorista trocar o som de Nova Corrida e o push respeitar
// isso em segundo plano/tela bloqueada é ter um canal PRÓPRIO por som
// possível, criado (idempotente) uma vez aqui. O backend escolhe qual canal
// usar no payload do push (`channelId: 'ride_<soundId>'`, ver
// CorridasService.notificarMotoristasConvocados / FcmService), lendo a
// preferência salva do motorista — não depende do app estar aberto pra saber
// qual som tocar. `sound: <id>` bate com o recurso nativo em
// android/app/src/main/res/raw/<id>.wav (prebuild não roda aqui, ver
// mobile/scripts/generate-notification-sounds.js).
async function ensureAndroidChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'TechDriver',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#00D1B2',
  });
  // 3 níveis de prioridade pras notificações "normais" (corrida em andamento,
  // pagamento, cancelamento, etc. — ver NotificationsService no backend).
  await Notifications.setNotificationChannelAsync('alta_prioridade', {
    name: 'TechDriver — Alta Prioridade',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 450, 120, 450],
    lightColor: '#00D1B2',
  });
  await Notifications.setNotificationChannelAsync('media_prioridade', {
    name: 'TechDriver — Corridas e Pagamentos',
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#00D1B2',
  });
  await Notifications.setNotificationChannelAsync('baixa_prioridade', {
    name: 'TechDriver — Avisos Gerais',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
  });
  // Um canal por som possível, só para o alerta de Nova Corrida.
  await Promise.all(NOTIFICATION_SOUNDS.map((sound) => Notifications.setNotificationChannelAsync(`ride_${sound.id}`, {
    name: `TechDriver — Nova Corrida (${sound.label})`,
    importance: Notifications.AndroidImportance.MAX,
    sound: sound.id,
    vibrationPattern: [0, 450, 120, 450, 120, 450],
    lightColor: '#00D1B2',
  })));
}

// Emuladores Android com Google Play também podem receber push. Caso o ambiente
// não suporte token nativo, a chamada abaixo falha e o log torna a configuração
// ausente visível, em vez de o painel aparentar uma entrega bem-sucedida.
async function registerDeviceToken() {
  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== 'granted') {
    console.warn('Permissão de notificações não concedida; o dispositivo não receberá push.');
    Alert.alert(
      'Notificações desativadas',
      'Ative as notificações do TechDriver nas configurações do Android para receber avisos do painel.',
    );
    return;
  }

  await ensureAndroidChannels();
  const token = await Notifications.getDevicePushTokenAsync();
  await notificationsService.registerPushToken(token.data as string);
}

// Chamado uma vez em DriverNavigator (só monta com o motorista autenticado).
// Cobre os 5 cenários do prompt de reconstrução da Central de Notificações:
// 1) foreground — handler acima + evento de socket abaixo atualizam lista/badge
//    na hora, sem precisar reabrir a tela;
// 2/3/4) background/tela bloqueada/app fechado — comportamento padrão do
//    OS/FCM sobre o payload notification:{title,body} (fcm.service.ts), nada
//    a fazer aqui além de garantir canal Android + token registrado;
// 5) persistência — nunca depende do push: GET /notifications é sempre a
//    fonte real (ver NotificationsScreen), o push é só o gatilho.
export function usePushNotifications() {
  const incrementUnread = useAppStore((s) => s.incrementUnreadNotifications);
  const incrementUnreadRef = useRef(incrementUnread);
  incrementUnreadRef.current = incrementUnread;
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';

  useEffect(() => {
    // Sem token registrado não existe dispositivo para o FCM entregar. Não
    // esconda esse erro, pois ele torna o painel um falso positivo de envio.
    registerDeviceToken().catch((error) => {
      console.warn('Não foi possível registrar o token de push.', error);
      Alert.alert(
        'Push não configurado',
        'Não foi possível registrar este aparelho para notificações. Confira a conexão com o servidor e a configuração do Firebase.',
      );
    });

    // Toque no push — cobre app em background E app morto (cold start), já
    // que addNotificationResponseReceivedListener também entrega a resposta
    // que abriu o app pela primeira vez. Sem notificationId no payload
    // (multicast de campanha, um único envio pra N destinatários — ver
    // notification-campaigns.service.ts.dispatch), cai na lista em vez de
    // adivinhar qual notificação abrir.
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      const notificationId = data?.notificationId as string | undefined;
      if (!navigationRef.isReady()) return;
      // BR-SOUND-003: toque no push de Nova Corrida vai pra Home (não pro
      // detalhe de notificação) — é lá que o polling existente
      // (useIncomingRideOffer.ts, GET /corridas/oferta-pendente) resolve o
      // estado real e mostra o Card de Oferta, cold-start ou não. Só o
      // motorista recebe RIDE_OFFER — o backend nunca manda esse tipo pro
      // passageiro, mas o guard por role deixa isso explícito aqui também.
      if (data?.type === 'RIDE_OFFER' && isDriver) {
        navigationRef.navigate(Routes.DRIVER_HOME as never);
        return;
      }
      // P0-22 / PUSH-03 — "nenhum motorista encontrado" abre a tela de
      // tentar de novo, não o detalhe genérico da notificação.
      const semMotorista = !isDriver ? rotaDoPushPassageiro(data) : null;
      if (semMotorista) {
        (navigationRef.navigate as any)(Routes.PASSENGER_NO_DRIVER_FOUND, semMotorista);
        return;
      }
      // Navegação imperativa fora de qualquer Navigator (mesmo caso de uso de
      // navigationRef documentado em navigationRef.ts) — dois args exige `any`
      // aqui porque o overload de `navigate` não infere tupla a partir de dois
      // `as never` separados (achado real, ver GlobalDevNavBar.tsx pro caso
      // de 1 arg, que já funciona só com `as never`).
      const notificationsRoute = isDriver ? Routes.DRIVER_NOTIFICATIONS : Routes.PASSENGER_NOTIFICATIONS;
      const notificationDetailRoute = isDriver ? Routes.DRIVER_NOTIFICATION_DETAIL : Routes.PASSENGER_NOTIFICATION_DETAIL;
      if (notificationId) {
        (navigationRef.navigate as any)(notificationDetailRoute, { id: notificationId });
      } else {
        navigationRef.navigate(notificationsRoute as never);
      }
    });

    // Mesma conexão compartilhada de useRideSocket.ts — a sala pessoal
    // `user:${userId}` já existe no backend (EventsGateway), só reaproveitada.
    const socket = getSocket();
    connectSocket();
    const handleNewNotification = () => incrementUnreadRef.current();
    socket.on('notification.new', handleNewNotification);

    return () => {
      responseSub.remove();
      socket.off('notification.new', handleNewNotification);
    };
  }, []);
}
