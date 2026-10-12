import 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import * as NavigationBar from 'expo-navigation-bar';
import { setStatusBarHidden } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { AppState, Keyboard, Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { AuthProvider } from '@core/auth/AuthContext';
import { LanguageProvider } from '@core/localization/LanguageContext';
import { ThemeProvider } from '@shared/theme/ThemeProvider';
import AppNavigator from '@navigation/AppNavigator';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Barra de status (topo — wifi/bateria/relógio) e barra de navegação
// (embaixo, só Android) escondidas de propósito em todo o app — nenhuma
// tela usa cabeçalho nativo, então nenhuma precisa desse espaço reservado.
// Reafirmado aqui (não só uma vez no boot) porque o Android moderno
// (edge-to-edge, a partir do SDK 35) pode "devolver" as barras sozinho em
// transições de tela/retomada do app — um único <StatusBar> declarativo no
// topo da árvore (como era antes) não sobrevivia a isso de forma
// confiável, causando o ícone reaparecer só em algumas telas. `expo-status-
// bar` (API imperativa, WindowInsetsController por baixo) é mais robusto
// que o `StatusBar` do react-native puro pra isto no Android atual.
function hideSystemUI() {
  try {
    setStatusBarHidden(true, 'none');
  } catch {
    // módulo nativo pode não estar pronto no primeiro tick — a chamada em
    // AppState 'active' logo abaixo cobre esse caso.
  }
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
    // Teclado abrindo/fechando devolve as barras no Android sem trocar o
    // foco da janela — nem o AppState nem a troca de tela pegam esse caso.
    const kbShow = Keyboard.addListener('keyboardDidShow', hideSystemUI);
    const kbHide = Keyboard.addListener('keyboardDidHide', hideSystemUI);

    return () => {
      sub.remove();
      kbShow.remove();
      kbHide.remove();
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* initialWindowMetrics: dá ao SafeAreaProvider o frame/insets corretos
          já no primeiro render (síncrono, do lado nativo). Sem isso, no
          Android edge-to-edge (SDK 54) o frame chega como 0/altura parcial no
          mount e telas montadas nesse instante — os wizards de cadastro, que
          são rota inicial do AuthNavigator — renderizavam com metade da
          altura (resto preto). Ver react-native-safe-area-context. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <AuthProvider>
          <ThemeProvider>
            <LanguageProvider>
              <AppNavigator />
            </LanguageProvider>
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
});
