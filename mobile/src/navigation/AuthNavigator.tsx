import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';
import { useAppStore } from '@store/app.store';

import LoginScreen from '@modules/auth/login/LoginScreen';
import PassengerSelfieScreen from '@modules/auth/passenger-register/PassengerSelfieScreen';
import DriverSelfieScreen from '@modules/auth/driver-register/DriverSelfieScreen';

const Stack = createNativeStackNavigator();

export default function AuthNavigator() {
  const pendingRole = useAppStore((s) => s.pendingRole);
  const initialRoute =
    pendingRole === 'driver' ? Routes.DRIVER_SELFIE :
    pendingRole === 'passenger' ? Routes.PASSENGER_SELFIE :
    Routes.LOGIN;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName={initialRoute}>
      <Stack.Screen name={Routes.LOGIN} component={LoginScreen} />
      <Stack.Screen name={Routes.FORGOT_PASSWORD} getComponent={() => require('@modules/auth/forgot-password/ForgotPasswordScreen').default} />

      {/* Passenger register */}
      <Stack.Screen name={Routes.PASSENGER_SELFIE} component={PassengerSelfieScreen} />
      <Stack.Screen name={Routes.PASSENGER_DATA} getComponent={() => require('@modules/auth/passenger-register/PassengerDataScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_SECURITY} getComponent={() => require('@modules/auth/passenger-register/PassengerSecurityScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_TERMS} getComponent={() => require('@modules/auth/passenger-register/PassengerTermsScreen').default} />

      {/* Driver register */}
      <Stack.Screen name={Routes.DRIVER_SELFIE} component={DriverSelfieScreen} />
      <Stack.Screen name={Routes.DRIVER_DATA} getComponent={() => require('@modules/auth/driver-register/DriverDataScreen').default} />
      <Stack.Screen name={Routes.DRIVER_DOCUMENTS_REGISTER} getComponent={() => require('@modules/auth/driver-register/DriverDocumentsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_BANKING_REGISTER} getComponent={() => require('@modules/auth/driver-register/DriverBankingScreen').default} />
      <Stack.Screen name={Routes.DRIVER_CREDENTIALS} getComponent={() => require('@modules/auth/driver-register/DriverCredentialsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_CONTRACT} getComponent={() => require('@modules/auth/driver-register/DriverContractScreen').default} />
    </Stack.Navigator>
  );
}
