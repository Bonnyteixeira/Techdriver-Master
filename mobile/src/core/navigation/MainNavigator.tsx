import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { COLORS } from '../theme/colors';
import { Platform } from 'react-native';

import { HomeScreen } from '../../modules/home/screens/HomeScreen';
import { HistoricoScreen } from '../../modules/historico/screens/HistoricoScreen';
import { WalletScreen } from '../../modules/wallet/screens/WalletScreen';
import { ProfileScreen } from '../../modules/profile/screens/ProfileScreen';
import { RideFlowScreen } from '../../modules/rides/screens/RideFlowScreen';
import { AvaliacaoScreen } from '../../modules/rides/screens/AvaliacaoScreen';

export type MainStackParamList = {
  Tabs: undefined;
  RideFlow: undefined;
  Avaliacao: { corridaId: string; motoristaNome?: string };
};

export type TabParamList = {
  Inicio: undefined;
  Historico: undefined;
  Carteira: undefined;
  Perfil: undefined;
};

const Stack = createNativeStackNavigator<MainStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

function TabNavigator() {
  const { usuario } = useAuth();
  const ehMotorista = usuario?.perfilAtivo === 'motorista';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.PRIMARY,
        tabBarInactiveTintColor: COLORS.TEXT_LIGHT,
        tabBarStyle: {
          backgroundColor: COLORS.WHITE,
          borderTopColor: COLORS.BORDER,
          paddingBottom: Platform.OS === 'ios' ? 20 : 8,
          paddingTop: 8,
          height: Platform.OS === 'ios' ? 84 : 64,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color, size }) => {
          const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
            Inicio: ehMotorista ? 'car' : 'home',
            Historico: 'time-outline',
            Carteira: 'wallet-outline',
            Perfil: 'person-outline',
          };
          return <Ionicons name={icons[route.name] ?? 'ellipse'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Inicio" component={HomeScreen} options={{ title: 'Início' }} />
      <Tab.Screen name="Historico" component={HistoricoScreen} options={{ title: 'Histórico' }} />
      <Tab.Screen name="Carteira" component={WalletScreen} options={{ title: 'Carteira' }} />
      <Tab.Screen name="Perfil" component={ProfileScreen} options={{ title: 'Perfil' }} />
    </Tab.Navigator>
  );
}

export function MainNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Tabs" component={TabNavigator} />
      <Stack.Screen name="RideFlow" component={RideFlowScreen} />
      <Stack.Screen
        name="Avaliacao"
        component={AvaliacaoScreen}
        options={{ presentation: 'modal' }}
      />
    </Stack.Navigator>
  );
}
