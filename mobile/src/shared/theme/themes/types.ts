export type ThemeMode = 'light' | 'dark' | 'gold';

export interface ThemeColors {
  // ── Backgrounds ──────────────────────────────────────────────────────────
  background: string;
  backgroundSecondary: string;
  surface: string;
  surfaceSecondary: string;
  card: string;
  cardBorder: string;
  mapBg: string;

  // ── Text ─────────────────────────────────────────────────────────────────
  text: string;
  textSecondary: string;
  textDisabled: string;
  textInverse: string;

  // ── Primary ──────────────────────────────────────────────────────────────
  primary: string;
  primaryLight: string;
  primaryDark: string;

  // ── Aliases (compat com telas existentes) ─────────────────────────────────
  turquoise: string;       // = primary
  turquoiseLight: string;  // = primaryLight
  turquoiseDark: string;   // = primaryDark
  authBg: string;          // = background
  authSurface: string;     // = surface
  authBorder: string;      // = border
  authText: string;        // texto digitado/label principal em telas de auth — pode
                            // divergir de `text` quando o fundo de auth não acompanha
                            // o tom geral do tema (ex.: Gold é escuro no app, mas a
                            // imagem/superfície de auth é clara)
  authTextSecondary: string; // = textSecondary
  authPlaceholder: string;  // = textDisabled
  white: string;
  black: string;
  starGold: string;
  pinOrigin: string;
  avatarPurple: string;

  // ── Texto de acento ──────────────────────────────────────────────────────
  // Mesma cor de `turquoise`/`starGold` nos 3 temas por padrão — só existem
  // como campos separados pra o ScreenBackground poder substituí-los por um
  // tom escuro SÓ no tema Gold (fundo real das telas é claro/creme lá, e
  // turquoise/starGold nesse tema viraram tons de ouro claros, ilegíveis
  // como texto sobre esse fundo — ver ScreenBackground.tsx). Nunca usar isto
  // pra `backgroundColor`/ícone — só pra `color` de `<Text>`.
  turquoiseText: string;
  starGoldText: string;

  // ── Borders ───────────────────────────────────────────────────────────────
  border: string;
  overlay: string;

  // ── Semantic ─────────────────────────────────────────────────────────────
  success: string;
  warning: string;
  error: string;
  info: string;
  sos: string;
  sosLight: string;
}

export interface ThemeSpacing {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
  xxxl: number;
}

export interface ThemeRadius {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
  full: number;
}

export interface ThemeTypography {
  fontFamily: {
    regular: string;
    medium: string;
    semiBold: string;
    bold: string;
  };
  fontSize: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    xxxl: number;
    display: number;
  };
  lineHeight: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    xxxl: number;
  };
  fontWeight: {
    regular: '400';
    medium: '500';
    semiBold: '600';
    bold: '700';
    extraBold: '800';
  };
}

export interface ThemeShadow {
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
}

export interface ThemeShadows {
  sm: ThemeShadow | undefined;
  md: ThemeShadow | undefined;
  lg: ThemeShadow | undefined;
  xl: ThemeShadow | undefined;
}

export interface ThemeDefinition {
  mode: ThemeMode;
  colors: ThemeColors;
  spacing: ThemeSpacing;
  radius: ThemeRadius;
  typography: ThemeTypography;
  shadows: ThemeShadows;
}
