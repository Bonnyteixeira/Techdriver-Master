import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import AuthNavigator from './AuthNavigator';
import PassengerNavigator from './PassengerNavigator';
import DriverNavigator from './DriverNavigator';
import OnboardingNavigator from './OnboardingNavigator';
import { Routes } from './routes';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const devHomeRole = useAppStore((s) => s.devHomeRole);

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading]);

  // Tema já tem um default seguro (dark) desde o primeiro render — só o auth precisa bloquear a splash
  if (isLoading) return null;

  const resolveScreen = () => {
    // Dev bypass: skip auth entirely to navigate directly to home modules
    if (__DEV__ && devHomeRole === 'driver') {
      return <Stack.Screen name={Routes.DRIVER_ROOT} component={DriverNavigator} />;
    }
    if (__DEV__ && devHomeRole === 'passenger') {
      return <Stack.Screen name={Routes.PASSENGER_ROOT} component={PassengerNavigator} />;
    }
    if (!onboardingDone) {
      return <Stack.Screen name={Routes.ONBOARDING} component={OnboardingNavigator} />;
    }
    if (!isAuthenticated) {
      return <Stack.Screen name={Routes.AUTH} component={AuthNavigator} />;
    }
    if (user?.role === 'driver') {
      return <Stack.Screen name={Routes.DRIVER_ROOT} component={DriverNavigator} />;
    }
    return <Stack.Screen name={Routes.PASSENGER_ROOT} component={PassengerNavigator} />;
  };

  return (
    <NavigationContainer>
      <StatusBar hidden translucent backgroundColor="transparent" />
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {resolveScreen()}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
