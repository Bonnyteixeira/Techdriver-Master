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
  // Central de Aparência — modo automático (BR-THEME-009): quando true,
  // `theme` segue o esquema claro/escuro do aparelho e ignora a última
  // escolha manual (que fica preservada em `manualTheme` pra quando o
  // usuário desativar o automático de novo). Gold nunca é escolhido pelo
  // automático (BR-THEME-009 nota).
  autoMode: boolean;
  setAutoMode: (enabled: boolean) => void;
  manualTheme: ThemeMode;
  // true enquanto a troca de tema está sendo persistida no backend — usado
  // pra feedback visual (ex.: spinner no modal de confirmação), nunca
  // bloqueia a aplicação local do tema (offline-first).
  changingTheme: boolean;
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
  autoMode: false,
  setAutoMode: () => {},
  manualTheme: 'dark',
  changingTheme: false,
});
