import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Routes } from './routes';
import SplashScreen from '@modules/onboarding/splash/SplashScreen';
import WelcomeScreen from '@modules/onboarding/welcome/WelcomeScreen';
import CountryScreen from '@modules/onboarding/location/CountryScreen';
import ProfileSelectionScreen from '@modules/onboarding/profile/ProfileSelectionScreen';

const Stack = createNativeStackNavigator();

export default function OnboardingNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, statusBarHidden: true, animation: 'fade' }}>
      <Stack.Screen name={Routes.SPLASH} component={SplashScreen} />
      <Stack.Screen name={Routes.WELCOME} component={WelcomeScreen} />
      <Stack.Screen name={Routes.COUNTRY} component={CountryScreen} />
      <Stack.Screen name={Routes.PROFILE_SELECTION} component={ProfileSelectionScreen} />
    </Stack.Navigator>
  );
}
