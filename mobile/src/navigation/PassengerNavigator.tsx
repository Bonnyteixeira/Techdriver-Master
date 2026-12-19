import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { fetchCompletarCadastroPassageiro } from '@modules/passenger-registration/completar/completarCadastroPassageiro';
import { Routes } from './routes';
import { usePushNotifications } from '@modules/shared/notifications/usePushNotifications';

import HomeScreen from '@modules/passenger/home/HomeScreen';

const Stack = createNativeStackNavigator();

export default function PassengerNavigator() {
  // Mesmo padrão de DriverNavigator — só monta com o passageiro já
  // autenticado (AppNavigator só renderiza PassengerNavigator nesse caso).
  usePushNotifications();

  // Passageiro cadastrado pelo painel com cadastro incompleto abre direto no
  // "Completar cadastro". Falha de rede não prende ninguém: cai na Home.
  const [initialRoute, setInitialRoute] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    fetchCompletarCadastroPassageiro()
      .then((r) => { if (vivo) setInitialRoute(r.incompleto ? Routes.PASSENGER_COMPLETE_REGISTRATION : Routes.PASSENGER_HOME); })
      .catch(() => { if (vivo) setInitialRoute(Routes.PASSENGER_HOME); });
    return () => { vivo = false; };
  }, []);

  if (!initialRoute) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}><ActivityIndicator color="#5EEAD4" /></View>;
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, statusBarHidden: true }} initialRouteName={initialRoute}>
      <Stack.Screen name={Routes.PASSENGER_HOME} component={HomeScreen} />
      <Stack.Screen name={Routes.PASSENGER_COMPLETE_REGISTRATION} getComponent={() => require('@modules/passenger-registration/completar/PassengerCompleteRegistrationScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_PHONE_OTP} getComponent={() => require('@modules/shared/phone-otp/PhoneOtpScreen').default} />
      {/* RN-075 — troca de perfil e cadastro de motorista com a mesma conta. */}
      <Stack.Screen name={Routes.SWITCH_PROFILE} getComponent={() => require('@modules/shared/profiles/SwitchProfileScreen').default} />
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
      <Stack.Screen name={Routes.PASSENGER_RIDES} getComponent={() => require('@modules/passenger/rides/RidesScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_REQUEST} getComponent={() => require('@modules/passenger/rides/RideRequestScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_CONFIRM_PAYMENT} getComponent={() => require('@modules/passenger/rides/ConfirmPaymentScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_TRACKING} getComponent={() => require('@modules/passenger/rides/RideTrackingScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_ACTIVE} getComponent={() => require('@modules/passenger/rides/RideActiveScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_COMPLETED} getComponent={() => require('@modules/passenger/rides/RideCompletedScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_NO_DRIVER_FOUND} getComponent={() => require('@modules/passenger/rides/NoDriverFoundScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_CATEGORY_DETAIL} getComponent={() => require('@modules/passenger/rides/CategoryDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PICKUP_ADJUST} getComponent={() => require('@modules/passenger/rides/PickupAdjustScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SCHEDULE_RIDE} getComponent={() => require('@modules/passenger/scheduling/ScheduleRideScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SCHEDULED_RIDES} getComponent={() => require('@modules/passenger/scheduling/ScheduledRidesScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_NOTIFICATIONS} getComponent={() => require('@modules/shared/notifications/NotificationsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_NOTIFICATION_DETAIL} getComponent={() => require('@modules/shared/notifications/NotificationDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_HISTORY} getComponent={() => require('@modules/passenger/history/HistoryScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_DETAIL} getComponent={() => require('@modules/passenger/history/RideDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_RECEIPT} getComponent={() => require('@modules/passenger/history/RideReceiptScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FARE_DISPUTE} getComponent={() => require('@modules/passenger/disputes/FareDisputeScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FARE_DISPUTE_DETAIL} getComponent={() => require('@modules/passenger/disputes/FareDisputeDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_TIP} getComponent={() => require('@modules/passenger/tips/TipScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PAYMENT_FAILED} getComponent={() => require('@modules/passenger/payments/PaymentFailedScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PIX_PAYMENT} getComponent={() => require('@modules/passenger/payments/PixPaymentScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PIX_EXPIRED} getComponent={() => require('@modules/passenger/payments/PixPaymentScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_WALLET} getComponent={() => require('@modules/passenger/wallet/WalletScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PAYMENTS} getComponent={() => require('@modules/passenger/payments/PaymentsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REFERRALS} getComponent={() => require('@modules/shared/referrals/ReferralsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAVORITES} getComponent={() => require('@modules/passenger/favorites/FavoritesScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAVORITE_DETAIL} getComponent={() => require('@modules/passenger/favorites/FavoriteDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAQ} getComponent={() => require('@modules/shared/faq/FAQScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAQ_ARTICLE} getComponent={() => require('@modules/shared/faq/ArticleDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAQ_FAVORITES} getComponent={() => require('@modules/shared/faq/FavoritesScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SUPPORT_CHAT} getComponent={() => require('@modules/shared/faq/SupportChatScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SOS} getComponent={() => require('@modules/shared/sos/SOSScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_CHAT} getComponent={() => require('@modules/shared/ride-chat/ChatCorridaScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SOS_CONTACTS} getComponent={() => require('@modules/shared/sos/EmergencyContactsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SOS_REPORT} getComponent={() => require('@modules/shared/sos/ReportOccurrenceScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SOS_HISTORY} getComponent={() => require('@modules/shared/sos/SOSHistoryScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_LANGUAGE} getComponent={() => require('@modules/shared/language/LanguageScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_COMPLAINTS} getComponent={() => require('@modules/passenger/complaints/ComplaintsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_COMPLAINT_DETAIL} getComponent={() => require('@modules/passenger/complaints/ComplaintDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_LOST_FOUND} getComponent={() => require('@modules/passenger/lost-found/LostFoundScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_LOST_ITEM_DETAIL} getComponent={() => require('@modules/passenger/lost-found/LostItemDetailScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_CITY_CENTER} getComponent={() => require('@modules/passenger/city-center/CityCenterScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_ABOUT} getComponent={() => require('@modules/shared/about/AboutScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_ABOUT_POLICY} getComponent={() => require('@modules/shared/about/LegalDocumentScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PROFILE} getComponent={() => require('@modules/passenger/account/ProfileScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_EDIT_PROFILE} getComponent={() => require('@modules/passenger/account/EditProfileScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_DELETE_ACCOUNT} getComponent={() => require('@modules/passenger/account/DeleteAccountScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_LOGOUT} getComponent={() => require('@modules/passenger/account/LogoutScreen').default} />
      <Stack.Screen name={Routes.THEME_SETTINGS} getComponent={() => require('@modules/settings/AparenciaScreen').default} />
      <Stack.Screen name={Routes.SECURITY_SETTINGS} getComponent={() => require('@modules/settings/SegurancaScreen').default} />
      <Stack.Screen name={Routes.CHANGE_PASSWORD} getComponent={() => require('@modules/settings/ChangePasswordScreen').default} />
      <Stack.Screen name={Routes.TWO_FACTOR_SETUP} getComponent={() => require('@modules/settings/TwoFactorSetupScreen').default} />
    </Stack.Navigator>
  );
}
