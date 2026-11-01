import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';
import { useAppStore } from '@store/app.store';

import LoginScreen from '@modules/auth/login/LoginScreen';
import PassengerRegSelfieScreen from '@modules/passenger-registration/screens/SelfieScreen';
import ProfilePhotoScreen from '@modules/driver-registration/screens/ProfilePhotoScreen';

const Stack = createNativeStackNavigator();

export default function AuthNavigator() {
  const pendingRole = useAppStore((s) => s.pendingRole);
  const initialRoute =
    pendingRole === 'driver' ? Routes.DRIVER_REG_PHOTO :
    pendingRole === 'passenger' ? Routes.PASSENGER_REG_SELFIE :
    Routes.LOGIN;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, statusBarHidden: true }} initialRouteName={initialRoute}>
      <Stack.Screen name={Routes.LOGIN} component={LoginScreen} />
      <Stack.Screen name={Routes.MFA_VERIFY} getComponent={() => require('@modules/auth/login-steps/MfaVerifyScreen').default} />
      <Stack.Screen name={Routes.PASSWORD_CHANGE_REQUIRED} getComponent={() => require('@modules/auth/login-steps/PasswordChangeRequiredScreen').default} />
      <Stack.Screen name={Routes.SERVICE_UNAVAILABLE} getComponent={() => require('@modules/shared/service-unavailable/ServiceUnavailableScreen').default} />
      <Stack.Screen name={Routes.CHANGE_CITY} getComponent={() => require('@modules/shared/service-unavailable/ChangeCityScreen').default} />
      <Stack.Screen name={Routes.FORGOT_PASSWORD} getComponent={() => require('@modules/auth/forgot-password/ForgotPasswordScreen').default} />

      {/* Passenger register — wizard dinâmico (7 etapas + conclusão) */}
      <Stack.Screen name={Routes.PASSENGER_REG_SELFIE} component={PassengerRegSelfieScreen} />
      <Stack.Screen name={Routes.PASSENGER_REG_PERSONAL} getComponent={() => require('@modules/passenger-registration/screens/PersonalDataScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_PHONE_OTP} getComponent={() => require('@modules/shared/phone-otp/PhoneOtpScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_ADDRESS} getComponent={() => require('@modules/passenger-registration/screens/AddressScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_CREDENTIALS} getComponent={() => require('@modules/passenger-registration/screens/CredentialsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_EMERGENCY_CONTACT} getComponent={() => require('@modules/passenger-registration/screens/EmergencyContactScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_PAYMENT} getComponent={() => require('@modules/passenger-registration/screens/PaymentMethodsScreen').default} />
      <Stack.Screen name={Routes.PASSENGER_REG_TERMS} getComponent={() => require('@modules/passenger-registration/screens/TermsScreen').default} />

      {/* Driver register — wizard dinâmico (10 etapas) */}
      <Stack.Screen name={Routes.DRIVER_REG_PHOTO} component={ProfilePhotoScreen} />
      <Stack.Screen name={Routes.DRIVER_REG_PERSONAL} getComponent={() => require('@modules/driver-registration/screens/PersonalDataScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_PHONE_OTP} getComponent={() => require('@modules/shared/phone-otp/PhoneOtpScreen').default} />
      <Stack.Screen name={Routes.DRIVER_REG_ADDRESS} getComponent={() => require('@modules/driver-registration/screens/AddressScreen').default} />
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
