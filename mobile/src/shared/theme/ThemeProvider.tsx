import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Appearance, ColorSchemeName, Image, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeContext } from './ThemeContext';
import { ThemeMode, ThemeDefinition } from './themes/types';
import { ThemeAssets } from './assets/darkAssets';
import { lightTheme } from './themes/light';
import { darkTheme } from './themes/dark';
import { goldTheme } from './themes/gold';
import { lightAssets } from './assets/lightAssets';
import { darkAssets } from './assets/darkAssets';
import { goldAssets } from './assets/goldAssets';
import { themeService } from './theme.service';
import { useAuth } from '@core/auth/AuthContext';

const STORAGE_KEY = '@techdriver:theme';
const AUTO_MODE_KEY = '@techdriver:themeAutoMode';
const DEFAULT_THEME: ThemeMode = 'light'; // primeira abertura do app (sem preferência salva/no servidor) sempre abre no Light

const themeMap: Record<ThemeMode, ThemeDefinition> = {
  light: lightTheme,
  dark: darkTheme,
  gold: goldTheme,
};

const assetsMap: Record<ThemeMode, ThemeAssets> = {
  light: lightAssets,
  dark: darkAssets,
  gold: goldAssets,
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'gold';
}

function schemeToThemeMode(scheme: ColorSchemeName): ThemeMode {
  return scheme === 'light' ? 'light' : 'dark';
}

interface ThemeProviderProps {
  children: React.ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  // `manualTheme`: última escolha explícita do usuário (persistida local +
  // backend). `autoMode` ligado faz o tema efetivo seguir o aparelho sem
  // apagar essa escolha — ela volta a valer assim que o automático é
  // desligado (BR-THEME-009).
  const [manualTheme, setManualThemeState] = useState<ThemeMode>(DEFAULT_THEME);
  const [autoMode, setAutoModeState] = useState(false);
  const [deviceScheme, setDeviceScheme] = useState<ColorSchemeName>(Appearance.getColorScheme());
  const [isThemeReady, setIsThemeReady] = useState(false);
  const [changingTheme, setChangingTheme] = useState(false);

  // `user` só existe depois de logado — ThemeProvider funciona igual antes
  // disso (splash/login já usam tema, só não há preferência de servidor pra
  // sincronizar ainda). Ver App.tsx: AuthProvider agora envolve ThemeProvider.
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(AUTO_MODE_KEY)])
      .then(([savedTheme, savedAuto]) => {
        if (isThemeMode(savedTheme)) setManualThemeState(savedTheme);
        if (savedAuto === '1') setAutoModeState(true);
      })
      .catch(() => {})
      .finally(() => setIsThemeReady(true));
  }, []);

  // Modo automático: acompanha claro/escuro do sistema operacional em tempo
  // real (BR-THEME-009), sem precisar reabrir o app.
  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => setDeviceScheme(colorScheme));
    return () => sub.remove();
  }, []);

  // BR-THEME-001/006: o servidor é a fonte de verdade por usuário — ao
  // logar (ou trocar de aparelho), se `preferred_theme` divergir do que está
  // salvo localmente, o servidor prevalece. Não roda enquanto o modo
  // automático estiver ativo (ele já sobrepõe a escolha manual de propósito).
  useEffect(() => {
    if (!isThemeReady || autoMode) return;
    const serverTheme = user?.preferredTheme;
    if (isThemeMode(serverTheme) && serverTheme !== manualTheme) {
      setManualThemeState(serverTheme);
      AsyncStorage.setItem(STORAGE_KEY, serverTheme).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isThemeReady, autoMode, user?.preferredTheme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    // Aplica na hora e local-first (BR-THEME-002/003/004/010): a escolha vale
    // imediatamente em todo o app e funciona sem internet; o PATCH pro
    // backend é best-effort e nunca desfaz a escolha em caso de falha.
    setAutoModeState(false);
    setManualThemeState(mode);
    AsyncStorage.setItem(STORAGE_KEY, mode).catch(() => {});
    AsyncStorage.setItem(AUTO_MODE_KEY, '0').catch(() => {});
    if (user) {
      setChangingTheme(true);
      themeService.updateMyTheme(mode).catch(() => {}).finally(() => setChangingTheme(false));
    }
  }, [user]);

  const setAutoMode = useCallback((enabled: boolean) => {
    setAutoModeState(enabled);
    AsyncStorage.setItem(AUTO_MODE_KEY, enabled ? '1' : '0').catch(() => {});
  }, []);

  const theme: ThemeMode = autoMode ? schemeToThemeMode(deviceScheme) : manualTheme;
  const themeDefinition = themeMap[theme];
  const assets = assetsMap[theme];

  // Cross-theme transition (fade suave, sem travar a UI — useNativeDriver
  // roda na thread nativa) toda vez que o tema efetivo muda, cobrindo toda a
  // árvore de telas de uma vez só, sem cada tela precisar implementar nada.
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    fadeAnim.setValue(0.35);
    Animated.timing(fadeAnim, { toValue: 1, duration: 240, useNativeDriver: true }).start();
  }, [theme, fadeAnim]);

  const value = useMemo(
    () => ({
      theme,
      themeDefinition,
      colors: themeDefinition.colors,
      spacing: themeDefinition.spacing,
      radius: themeDefinition.radius,
      typography: themeDefinition.typography,
      shadows: themeDefinition.shadows,
      assets,
      isThemeReady,
      setTheme,
      autoMode,
      setAutoMode,
      manualTheme,
      changingTheme,
    }),
    [theme, themeDefinition, assets, isThemeReady, setTheme, autoMode, setAutoMode, manualTheme, changingTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {/* Pré-carrega só as imagens do tema ativo — evita decodificar assets dos outros 2 temas à toa */}
      <View style={preloadStyle.hidden} pointerEvents="none">
        <Image source={assets.splash} style={preloadStyle.img} />
        <Image source={assets.welcome} style={preloadStyle.img} />
        <Image source={assets.location} style={preloadStyle.img} />
        <Image source={assets.profile} style={preloadStyle.img} />
      </View>
      <Animated.View style={[preloadStyle.fill, { opacity: fadeAnim }]}>{children}</Animated.View>
    </ThemeContext.Provider>
  );
}

const preloadStyle = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  img: { width: 1, height: 1 },
  fill: { flex: 1 },
});
