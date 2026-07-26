import 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import * as NavigationBar from 'expo-navigation-bar';
import React, { useEffect } from 'react';
import { AppState, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@core/auth/AuthContext';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import AppNavigator from '@navigation/AppNavigator';

SplashScreen.preventAutoHideAsync().catch(() => {});

function hideSystemUI() {
  if (Platform.OS !== 'android') return;
  NavigationBar.setVisibilityAsync('hidden').catch(() => {});
  NavigationBar.setBehaviorAsync('overlay-swipe').catch(() => {});
}

// Aplica na inicialização antes mesmo do React montar
hideSystemUI();

export default function App() {
  useEffect(() => {
    hideSystemUI();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') hideSystemUI();
    });

    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <AppNavigator />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
});
