import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';
import { usePushNotifications } from '@modules/driver/notifications/usePushNotifications';

import HomeScreen from '@modules/driver/home/HomeScreen';

const Stack = createNativeStackNavigator();

export default function DriverNavigator() {
  // Só monta aqui dentro — AppNavigator só renderiza DriverNavigator com o
  // motorista já autenticado (ver isDriverActive em AppNavigator.tsx), então
  // isso já cobre "registra push só quando logado" sem checagem extra.
  usePushNotifications();

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name={Routes.DRIVER_HOME} component={HomeScreen} />
      <Stack.Screen name={Routes.DRIVER_RIDES} getComponent={() => require('@modules/driver/rides/RidesScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOUND_GALLERY} getComponent={() => require('@modules/driver/sounds/SoundGalleryScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RIDE_ACTIVE} getComponent={() => require('@modules/driver/rides/RideActiveScreen').default} />
      <Stack.Screen name={Routes.DRIVER_RIDE_COMPLETED} getComponent={() => require('@modules/driver/rides/RideCompletedScreen').default} />
      <Stack.Screen name={Routes.DRIVER_NOTIFICATIONS} getComponent={() => require('@modules/driver/notifications/NotificationsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_NOTIFICATION_DETAIL} getComponent={() => require('@modules/driver/notifications/NotificationDetailScreen').default} />
      <Stack.Screen name={Routes.DRIVER_HISTORY} getComponent={() => require('@modules/driver/history/HistoryScreen').default} />
      <Stack.Screen name={Routes.DRIVER_WALLET} getComponent={() => require('@modules/driver/wallet/WalletScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REFERRALS} getComponent={() => require('@modules/driver/referrals/ReferralsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_EARNINGS} getComponent={() => require('@modules/driver/earnings/EarningsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_FAQ} getComponent={() => require('@modules/driver/faq/FAQScreen').default} />
      <Stack.Screen name={Routes.DRIVER_SOS} getComponent={() => require('@modules/driver/sos/SOSScreen').default} />
      <Stack.Screen name={Routes.DRIVER_LANGUAGE} getComponent={() => require('@modules/driver/language/LanguageScreen').default} />
      <Stack.Screen name={Routes.DRIVER_COMPLAINTS} getComponent={() => require('@modules/driver/complaints/ComplaintsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_ABOUT} getComponent={() => require('@modules/driver/about/AboutScreen').default} />
      <Stack.Screen name={Routes.DRIVER_VEHICLE} getComponent={() => require('@modules/driver/vehicle/VehicleInfoScreen').default} />
      <Stack.Screen name={Routes.DRIVER_EDIT_VEHICLE} getComponent={() => require('@modules/driver/vehicle/EditVehicleScreen').default} />
      <Stack.Screen name={Routes.DRIVER_VEHICLE_PHOTOS} getComponent={() => require('@modules/driver/vehicle/VehiclePhotosScreen').default} />
      <Stack.Screen name={Routes.DRIVER_VEHICLE_DOCUMENTS} getComponent={() => require('@modules/driver/vehicle/VehicleDocumentsScreen').default} />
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
      <Stack.Screen name={Routes.THEME_SETTINGS} getComponent={() => require('@modules/settings/ThemeSettingsScreen').default} />
      <Stack.Screen name={Routes.SECURITY_SETTINGS} getComponent={() => require('@modules/settings/SecuritySettingsScreen').default} />
    </Stack.Navigator>
  );
}
