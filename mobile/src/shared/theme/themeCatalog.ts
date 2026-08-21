import { ThemeMode } from './themes/types';
import { lightTheme } from './themes/light';
import { darkTheme } from './themes/dark';
import { goldTheme } from './themes/gold';

// Catálogo da Central de Aparência (BR-THEME-011: arquitetura preparada pra
// novos temas sem refatoração) — cada tema ativo aponta pra sua própria
// `ThemeDefinition` (fonte real de cor, nunca duplicada aqui) e carrega só os
// metadados que a tela de seleção precisa (ícone, textos, se participa do
// modo automático). Adicionar um tema de verdade no futuro (Emerald, Tech
// Orange, Corporate Silver...) é: 1) criar a paleta em themes/<nome>.ts,
// registrá-la em themes/index.ts + ThemeProvider.themeMap/assetsMap (como já
// é hoje pra light/dark/gold), e 2) acrescentar uma entrada aqui — a tela
// (AparenciaScreen) não muda uma linha, ela só itera este array.
export interface ThemeCatalogEntry {
  mode: ThemeMode;
  label: string;
  description: string;
  icon: string;
  isDefault?: boolean;
  isPremium?: boolean;
  // Gold Premium não participa do modo automático (claro/escuro do
  // aparelho) — BR-THEME-009 é sempre binário claro/escuro, não faria
  // sentido o sistema "escolher" um tema dourado sozinho.
  availableInAutoMode: boolean;
  colors: { background: string; surface: string; primary: string; text: string; textSecondary: string };
}

export const THEME_CATALOG: ThemeCatalogEntry[] = [
  {
    mode: 'light',
    label: 'Light',
    description: 'Tema claro com visual limpo e profissional.',
    icon: '☀️',
    availableInAutoMode: true,
    colors: {
      background: lightTheme.colors.background,
      surface: lightTheme.colors.surface,
      primary: lightTheme.colors.primary,
      text: lightTheme.colors.text,
      textSecondary: lightTheme.colors.textSecondary,
    },
  },
  {
    mode: 'dark',
    label: 'Dark Blue',
    description: 'Tema corporativo com tons escuros e tecnologia.',
    icon: '🌙',
    isDefault: true,
    availableInAutoMode: true,
    colors: {
      background: darkTheme.colors.background,
      surface: darkTheme.colors.surface,
      primary: darkTheme.colors.primary,
      text: darkTheme.colors.text,
      textSecondary: darkTheme.colors.textSecondary,
    },
  },
  {
    mode: 'gold',
    label: 'Gold Premium',
    description: 'Tema exclusivo com acabamento premium em dourado.',
    icon: '✨',
    isPremium: true,
    availableInAutoMode: false,
    colors: {
      background: goldTheme.colors.background,
      surface: goldTheme.colors.surface,
      primary: goldTheme.colors.primary,
      text: goldTheme.colors.text,
      textSecondary: goldTheme.colors.textSecondary,
    },
  },
];

// Temas ainda sem paleta implementada — só ilustram que a arquitetura
// comporta mais que os 3 atuais (cards "Em breve" na Central de Aparência,
// não selecionáveis).
export interface UpcomingThemeEntry {
  label: string;
  description: string;
  icon: string;
  previewColor: string;
}

export const UPCOMING_THEMES: UpcomingThemeEntry[] = [
  { label: 'Emerald', description: 'Verde esmeralda com acabamento executivo.', icon: '💎', previewColor: '#0F5132' },
  { label: 'Tech Orange', description: 'Laranja tecnológico de alto contraste.', icon: '🟠', previewColor: '#C2410C' },
  { label: 'Corporate Silver', description: 'Prata corporativo, minimalista.', icon: '⚙️', previewColor: '#71717A' },
];
