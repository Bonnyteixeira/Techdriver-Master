import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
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

const STORAGE_KEY = '@techdriver:theme';
const DEFAULT_THEME: ThemeMode = 'dark';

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

interface ThemeProviderProps {
  children: React.ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(DEFAULT_THEME);
  const [isThemeReady, setIsThemeReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'gold') {
          setThemeState(saved);
        }
      })
      .catch(() => {})
      .finally(() => setIsThemeReady(true));
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    AsyncStorage.setItem(STORAGE_KEY, mode).catch(() => {});
  }, []);

  const themeDefinition = themeMap[theme];
  const assets = assetsMap[theme];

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
    }),
    [theme, themeDefinition, assets, isThemeReady, setTheme],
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
      {children}
    </ThemeContext.Provider>
  );
}

const preloadStyle = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  img: { width: 1, height: 1 },
});
