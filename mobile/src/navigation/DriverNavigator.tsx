import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useAppStore } from '@store/app.store';
import { fetchDriverAccountStatus } from '@modules/driver/account-status/driverAccountStatus';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';
import { usePushNotifications } from '@modules/shared/notifications/usePushNotifications';
import { useSyncNotificationPreferences } from '@modules/driver/sounds/useSyncNotificationPreferences';
import { useAutoLock } from '@modules/driver/security/useAutoLock';

import HomeScreen from '@modules/driver/home/HomeScreen';

const Stack = createNativeStackNavigator();

export default function DriverNavigator() {
  // Só monta aqui dentro — AppNavigator só renderiza DriverNavigator com o
  // motorista já autenticado (ver isDriverActive em AppNavigator.tsx), então
  // isso já cobre "registra push só quando logado" sem checagem extra.
  usePushNotifications();
  useSyncNotificationPreferences();
  useAutoLock();

  // P0-16 / RN-037 — antes de abrir a Home, pergunta ao servidor se a conta
  // está ATIVA. Não ATIVA (ou falha na consulta) abre DRIVER_ACCOUNT_STATUS:
  // nunca cai no modo operacional por omissão.
  const setDriverOperational = useAppStore((s) => s.setDriverOperational);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const [initialRoute, setInitialRoute] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    fetchDriverAccountStatus()
      .then((st) => {
        if (!ativo) return;
        setDriverOperational(st.operacional);
        setIsOnline(st.operacional && st.onlineStatus !== 'OFFLINE');
        setInitialRoute(st.operacional ? Routes.DRIVER_HOME : Routes.DRIVER_ACCOUNT_STATUS);
      })
      .catch(() => {
        if (!ativo) return;
        setDriverOperational(null);
        setInitialRoute(Routes.DRIVER_ACCOUNT_STATUS);
      });
    return () => { ativo = false; };
  }, [setDriverOperational, setIsOnline]);

  if (!initialRoute) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, statusBarHidden: true }} initialRouteName={initialRoute}>
      <Stack.Screen name={Routes.DRIVER_HOME} component={HomeScreen} />
      <Stack.Screen name={Routes.SWITCH_PROFILE} getComponent={() => require('@modules/shared/profiles/SwitchProfileScreen').default} />
      <Stack.Screen name={Routes.DRIVER_ACCOUNT_STATUS} getComponent={() => require('@modules/driver/account-status/DriverAccountStatusScreen').default} />
      {/* "Completar cadastro" — motorista criado pelo painel completa o cadastro pelo mesmo wizard (pré-preenchido). */}
      <Stack.Screen name={Routes.DRIVER_REG_PHOTO} getComponent={() => require('@modules/driver-registration/screens/ProfilePhotoScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_PERSONAL} getComponent={() => require('@modules/driver-registration/screens/PersonalDataScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_ADDRESS} getComponent={() => require('@modules/driver-registration/screens/AddressScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_VEHICLE} getComponent={() => require('@modules/driver-registration/screens/VehicleScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_DOCUMENTS} getComponent={() => require('@modules/driver-registration/screens/DocumentsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_SERVICES} getComponent={() => require('@modules/driver-registration/screens/ServicesScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_BANKING} getComponent={() => require('@modules/driver-registration/screens/BankingScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_CONTRACT} getComponent={() => require('@modules/driver-registration/screens/ContractScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_MODALITY} getComponent={() => require('@modules/driver-registration/screens/OperationalModalityScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_PHONE_OTP} getComponent={() => require('@modules/shared/phone-otp/PhoneOtpScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RIDES} getComponent={() => require('@modules/driver/rides/RidesScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOUND_GALLERY} getComponent={() => require('@modules/driver/sounds/SomNotificacaoScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RIDE_ACTIVE} getComponent={() => require('@modules/driver/rides/RideActiveScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RIDE_SUMMARY} getComponent={() => require('@modules/driver/rides/DriverRideSummaryScreen').default} />
      <Stack.Screen name={Routes.DRIVER_NOTIFICATIONS} getComponent={() => require('@modules/shared/notifications/NotificationsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_NOTIFICATION_DETAIL} getComponent={() => require('@modules/shared/notifications/NotificationDetailScreen').default} />
      <Stack.Screen name={Routes.DRIVER_HISTORY} getComponent={() => require('@modules/driver/history/HistoryScreen').default} />
      <Stack.Screen name={Routes.DRIVER_WALLET} getComponent={() => require('@modules/driver/wallet/WalletScreen').default} />
      <Stack.Screen name={Routes.DRIVER_PLAN_AND_PAYMENTS} getComponent={() => require('@modules/driver/plano/MeuPlanoScreen').default} />
      <Stack.Screen name={Routes.DRIVER_MY_SERVICES} getComponent={() => require('@modules/driver/meus-servicos/MeusServicosScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REFERRALS} getComponent={() => require('@modules/shared/referrals/ReferralsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_EARNINGS} getComponent={() => require('@modules/driver/earnings/EarningsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_FAQ} getComponent={() => require('@modules/shared/faq/FAQScreen').default} />
      <Stack.Screen name={Routes.DRIVER_FAQ_ARTICLE} getComponent={() => require('@modules/shared/faq/ArticleDetailScreen').default} />
      <Stack.Screen name={Routes.DRIVER_FAQ_FAVORITES} getComponent={() => require('@modules/shared/faq/FavoritesScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SUPPORT_CHAT} getComponent={() => require('@modules/shared/faq/SupportChatScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOS} getComponent={() => require('@modules/shared/sos/SOSScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RIDE_CHAT} getComponent={() => require('@modules/shared/ride-chat/ChatCorridaScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOS_CONTACTS} getComponent={() => require('@modules/shared/sos/EmergencyContactsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOS_REPORT} getComponent={() => require('@modules/shared/sos/ReportOccurrenceScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOS_HISTORY} getComponent={() => require('@modules/shared/sos/SOSHistoryScreen').default} />
      <Stack.Screen name={Routes.DRIVER_LANGUAGE} getComponent={() => require('@modules/shared/language/LanguageScreen').default} />
      <Stack.Screen name={Routes.DRIVER_COMPLAINTS} getComponent={() => require('@modules/driver/complaints/ComplaintsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RATE_PASSENGER_LATER} getComponent={() => require('@modules/driver/ratings/RatePassengerLaterScreen').default} />
      <Stack.Screen name={Routes.DRIVER_PERFORMANCE} getComponent={() => require('@modules/driver/performance/PerformanceScreen').default} />
      <Stack.Screen name={Routes.DRIVER_PROGRESSION} getComponent={() => require('@modules/driver/progression/ProgressionScreen').default} />
      <Stack.Screen name={Routes.DRIVER_COMPLAINT_DETAIL} getComponent={() => require('@modules/driver/complaints/ComplaintDetailScreen').default} />
      <Stack.Screen name={Routes.DRIVER_LOST_ITEMS} getComponent={() => require('@modules/driver/lost-found/DriverLostItemsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_LOST_ITEM_DETAIL} getComponent={() => require('@modules/driver/lost-found/DriverLostItemDetailScreen').default} />
      <Stack.Screen name={Routes.DRIVER_ABOUT} getComponent={() => require('@modules/shared/about/AboutScreen').default} />
      <Stack.Screen name={Routes.DRIVER_ABOUT_POLICY} getComponent={() => require('@modules/shared/about/LegalDocumentScreen').default} />
      {/* Informações do Veículo — Central de Consulta/Documentação real, tudo
          numa tela só (ver VehicleInfoScreen). Editar/Fotos/Documentos como
          sub-telas separadas foram descontinuadas: essa tela nunca é um
          cadastro, então não existe fluxo de reescrever marca/modelo/etc.,
          só reenvio de documento (inline) e visualização em tela cheia. */}
      <Stack.Screen name={Routes.DRIVER_VEHICLE} getComponent={() => require('@modules/driver/vehicle/VehicleInfoScreen').default} />
      <Stack.Screen name={Routes.DRIVER_VEHICLE_PHOTOS} getComponent={() => require('@modules/driver/vehicle/VehiclePhotosScreen').default} />
      <Stack.Screen name={Routes.DRIVER_DOCUMENTS} getComponent={() => require('@modules/driver/documents/DocumentsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_UPLOAD_DOCUMENT} getComponent={() => require('@modules/driver/documents/UploadDocumentScreen').default} />
      <Stack.Screen name={Routes.DRIVER_DOCUMENT_DETAILS} getComponent={() => require('@modules/driver/documents/DocumentDetailsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_DOCUMENT_STATUS} getComponent={() => require('@modules/driver/documents/DocumentStatusScreen').default} />
      <Stack.Screen name={Routes.DRIVER_PAYMENT_METHODS} getComponent={() => require('@modules/driver/banking/PaymentMethodsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_WITHDRAW} getComponent={() => require('@modules/driver/banking/WithdrawScreen').default} />
      <Stack.Screen name={Routes.DRIVER_PROFILE} getComponent={() => require('@modules/driver/account/ProfileScreen').default} />
      <Stack.Screen name={Routes.DRIVER_EDIT_PROFILE} getComponent={() => require('@modules/driver/account/EditProfileScreen').default} />
      <Stack.Screen name={Routes.DRIVER_DELETE_ACCOUNT} getComponent={() => require('@modules/driver/account/DeleteAccountScreen').default} />
      <Stack.Screen name={Routes.DRIVER_LOGOUT} getComponent={() => require('@modules/driver/account/LogoutScreen').default} />
      <Stack.Screen name={Routes.THEME_SETTINGS} getComponent={() => require('@modules/settings/AparenciaScreen').default} />
      <Stack.Screen name={Routes.SECURITY_SETTINGS} getComponent={() => require('@modules/settings/SegurancaScreen').default} />
      <Stack.Screen name={Routes.CHANGE_PASSWORD} getComponent={() => require('@modules/settings/ChangePasswordScreen').default} />
      <Stack.Screen name={Routes.TWO_FACTOR_SETUP} getComponent={() => require('@modules/settings/TwoFactorSetupScreen').default} />
    </Stack.Navigator>
  );
}
