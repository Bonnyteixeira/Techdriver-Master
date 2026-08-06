import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';
import { useAppStore } from '@store/app.store';

import LoginScreen from '@modules/auth/login/LoginScreen';
import PassengerSelfieScreen from '@modules/auth/passenger-register/PassengerSelfieScreen';
import ProfilePhotoScreen from '@modules/driver-registration/screens/ProfilePhotoScreen';

const Stack = createNativeStackNavigator();

export default function AuthNavigator() {
  const pendingRole = useAppStore((s) => s.pendingRole);
  const initialRoute =
    pendingRole === 'driver' ? Routes.DRIVER_REG_PHOTO :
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

      {/* Driver register — wizard dinâmico (9 etapas) */}
      <Stack.Screen name={Routes.DRIVER_REG_PHOTO} component={ProfilePhotoScreen} />
      <Stack.Screen name={Routes.DRIVER_REG_PERSONAL} getComponent={() => require('@modules/driver-registration/screens/PersonalDataScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_VEHICLE} getComponent={() => require('@modules/driver-registration/screens/VehicleScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_DOCUMENTS} getComponent={() => require('@modules/driver-registration/screens/DocumentsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_SERVICES} getComponent={() => require('@modules/driver-registration/screens/ServicesScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_BANKING} getComponent={() => require('@modules/driver-registration/screens/BankingScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_CREDENTIALS} getComponent={() => require('@modules/driver-registration/screens/CredentialsScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_CONTRACT} getComponent={() => require('@modules/driver-registration/screens/ContractScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_MODALITY} getComponent={() => require('@modules/driver-registration/screens/OperationalModalityScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_SUCCESS} getComponent={() => require('@modules/driver-registration/screens/RegistrationSuccessScreen').default} />
    </Stack.Navigator>
  );
}
