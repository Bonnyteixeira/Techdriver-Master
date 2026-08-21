// Static design tokens (backwards-compatible)
export { colors } from './colors';
export { spacing } from './spacing';
export { typography } from './typography';
export { shadows } from './shadows';
export { radius } from './radius';

// Theme engine
export { ThemeProvider } from './ThemeProvider';
export { ThemeContext } from './ThemeContext';
export { useTheme } from './useTheme';
export { useThemedStyles } from './useThemedStyles';

// Theme definitions
export { lightTheme } from './themes/light';
export { darkTheme } from './themes/dark';
export { goldTheme } from './themes/gold';

// Paleta fixa dos cards do fluxo operacional do motorista (não segue o tema ativo)
export { rideFlowColors } from './rideFlowPalette';

// Assets
export { lightAssets, darkAssets, goldAssets } from './assets';

// Central de Aparência
export { themeService } from './theme.service';
export { THEME_CATALOG, UPCOMING_THEMES } from './themeCatalog';
export type { ThemeCatalogEntry, UpcomingThemeEntry } from './themeCatalog';

// Types
export type { ThemeMode, ThemeDefinition, ThemeColors, ThemeSpacing, ThemeRadius, ThemeTypography, ThemeShadows } from './themes/types';
export type { ThemeAssets } from './assets/darkAssets';
export type { ThemeContextValue } from './ThemeContext';
