export const colors = {
  // ─── Cor primária (teal/ciano) ────────────────────────────────────────────
  primary: '#00D4E8',
  primaryLight: '#4DE3F2',
  primaryDark: '#00A8BA',

  // Aliases mantidos por compatibilidade
  turquoise: '#00D4E8',
  turquoiseLight: '#4DE3F2',
  turquoiseDark: '#00A8BA',

  // ─── Semânticos ───────────────────────────────────────────────────────────
  success: '#27AE60',
  warning: '#F39C12',
  error: '#E74C3C',
  info: '#2980B9',

  // ─── Base ─────────────────────────────────────────────────────────────────
  white: '#FFFFFF',
  black: '#000000',

  // ─── Tema escuro (usado em todas as telas) ────────────────────────────────
  authBg: '#080E1A',
  authSurface: '#0F1A2E',
  authBorder: '#1B2D45',
  authPlaceholder: '#4A6080',
  authTextSecondary: '#7A8FA6',

  // ─── Tokens UI específicos ────────────────────────────────────────────────
  mapBg: '#0A1628',
  pinOrigin: '#4A9EFF',
  avatarPurple: '#7B68EE',
  starGold: '#FFD700',

  // ─── Tema claro (componentes legados — Modal, Input) ──────────────────────
  background: '#FFFFFF',
  backgroundSecondary: '#F9FAFB',
  surface: '#F9FAFB',
  textPrimary: '#111827',
  text: '#111827',
  textSecondary: '#6B7280',
  textDisabled: '#9CA3AF',
  textInverse: '#FFFFFF',
  border: '#E5E7EB',
  overlay: 'rgba(0,0,0,0.5)',
};

export type ColorKey = keyof typeof colors;
