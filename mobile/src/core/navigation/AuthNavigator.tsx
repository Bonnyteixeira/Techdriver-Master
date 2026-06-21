import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RegionSelectorScreen } from '../../modules/auth/screens/RegionSelectorScreen';
import { LoginScreen } from '../../modules/auth/screens/LoginScreen';
import { RegisterScreen } from '../../modules/auth/screens/RegisterScreen';

export type AuthStackParamList = {
  RegionSelector: undefined;
  Login: { cidadeId: string; cidadeNome: string; estadoNome: string };
  Register: { cidadeId: string; cidadeNome: string; estadoNome: string };
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <Stack.Navigator initialRouteName="RegionSelector" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="RegionSelector" component={RegionSelectorScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}
