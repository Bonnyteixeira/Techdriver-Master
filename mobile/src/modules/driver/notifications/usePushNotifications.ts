import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { connectSocket, getSocket } from '@core/api/socket';
import { navigationRef } from '@navigation/navigationRef';
import { Routes } from '@navigation/routes';
import { notificationsService } from '../services/notifications.service';
import { useAppStore } from '@store/app.store';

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

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'TechDriver',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#00D1B2',
  });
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

  await ensureAndroidChannel();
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
      const notificationId = response.notification.request.content.data?.notificationId as string | undefined;
      if (!navigationRef.isReady()) return;
      // Navegação imperativa fora de qualquer Navigator (mesmo caso de uso de
      // navigationRef documentado em navigationRef.ts) — dois args exige `any`
      // aqui porque o overload de `navigate` não infere tupla a partir de dois
      // `as never` separados (achado real, ver GlobalDevNavBar.tsx pro caso
      // de 1 arg, que já funciona só com `as never`).
      if (notificationId) {
        (navigationRef.navigate as any)(Routes.DRIVER_NOTIFICATION_DETAIL, { id: notificationId });
      } else {
        navigationRef.navigate(Routes.DRIVER_NOTIFICATIONS as never);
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
