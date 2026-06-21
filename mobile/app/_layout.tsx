import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider } from '../contexts/AuthContext';
import { CorridaProvider } from '../contexts/CorridaContext';
import { StyleSheet } from 'react-native';

// Mantém o splash nativo visível enquanto o app carrega
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    // Esconde o splash nativo após os providers serem montados
    void SplashScreen.hideAsync();
  }, []);

  return (
    <GestureHandlerRootView style={estilos.raiz}>
      <AuthProvider>
        <CorridaProvider>
          <StatusBar style="auto" />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="corrida" />
            <Stack.Screen
              name="avaliacao"
              options={{ presentation: 'modal' }}
            />
          </Stack>
        </CorridaProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
});
