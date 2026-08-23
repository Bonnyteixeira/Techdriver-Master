import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';

import HomeScreen from '@modules/passenger/home/HomeScreen';

const Stack = createNativeStackNavigator();

export default function PassengerNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name={Routes.PASSENGER_HOME} component={HomeScreen} />
      <Stack.Screen name={Routes.PASSENGER_RIDES} getComponent={() => require('@modules/passenger/rides/RidesScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_REQUEST} getComponent={() => require('@modules/passenger/rides/RideRequestScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_CONFIRM_PAYMENT} getComponent={() => require('@modules/passenger/rides/ConfirmPaymentScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_TRACKING} getComponent={() => require('@modules/passenger/rides/RideTrackingScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_ACTIVE} getComponent={() => require('@modules/passenger/rides/RideActiveScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_RIDE_COMPLETED} getComponent={() => require('@modules/passenger/rides/RideCompletedScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_NOTIFICATIONS} getComponent={() => require('@modules/passenger/notifications/NotificationsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_HISTORY} getComponent={() => require('@modules/passenger/history/HistoryScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_WALLET} getComponent={() => require('@modules/passenger/wallet/WalletScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_PAYMENTS} getComponent={() => require('@modules/passenger/payments/PaymentsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REFERRALS} getComponent={() => require('@modules/passenger/referrals/ReferralsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAVORITES} getComponent={() => require('@modules/passenger/favorites/FavoritesScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_FAQ} getComponent={() => require('@modules/passenger/faq/FAQScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SOS} getComponent={() => require('@modules/passenger/sos/SOSScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_LANGUAGE} getComponent={() => require('@modules/passenger/language/LanguageScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_COMPLAINTS} getComponent={() => require('@modules/passenger/complaints/ComplaintsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_LOST_FOUND} getComponent={() => require('@modules/passenger/lost-found/LostFoundScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_CITY_CENTER} getComponent={() => require('@modules/passenger/city-center/CityCenterScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_ABOUT} getComponent={() => require('@modules/passenger/about/AboutScreen').default} />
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
