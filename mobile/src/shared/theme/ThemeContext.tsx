import { createContext } from 'react';
import { ThemeDefinition, ThemeMode } from './themes/types';
import { ThemeAssets } from './assets/darkAssets';
import { darkTheme } from './themes/dark';
import { darkAssets } from './assets/darkAssets';

export interface ThemeContextValue {
  theme: ThemeMode;
  themeDefinition: ThemeDefinition;
  colors: ThemeDefinition['colors'];
  spacing: ThemeDefinition['spacing'];
  radius: ThemeDefinition['radius'];
  typography: ThemeDefinition['typography'];
  shadows: ThemeDefinition['shadows'];
  assets: ThemeAssets;
  isThemeReady: boolean;
  setTheme: (mode: ThemeMode) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  themeDefinition: darkTheme,
  colors: darkTheme.colors,
  spacing: darkTheme.spacing,
  radius: darkTheme.radius,
  typography: darkTheme.typography,
  shadows: darkTheme.shadows,
  assets: darkAssets,
  isThemeReady: false,
  setTheme: () => {},
});
