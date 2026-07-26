/**
 * @deprecated Este arquivo está obsoleto desde a implementação do Theme Engine V1.
 * Use `useTheme()` de `@shared/theme/useTheme` para acessar cores, espaçamentos e tipografia.
 * Fonte de verdade: src/shared/theme/
 * Remover este arquivo após migração completa de todos os componentes legados.
 */
export const Theme = {
  colors: {
    primary: '#1A56DB',
    primaryDark: '#1E40AF',
    primaryLight: '#EFF6FF',
    secondary: '#F59E0B',
    background: '#FFFFFF',
    surface: '#F9FAFB',
    text: '#111827',
    textSecondary: '#6B7280',
    textInverse: '#FFFFFF',
    error: '#EF4444',
    success: '#10B981',
    warning: '#F59E0B',
    border: '#E5E7EB',
    overlay: 'rgba(0,0,0,0.5)',
    sos: '#DC2626',
    sosLight: '#FEE2E2',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  radius: {
    sm: 4,
    md: 8,
    lg: 16,
    xl: 24,
    full: 9999,
  },
  fontSize: {
    xs: 10,
    sm: 12,
    md: 14,
    base: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
    display: 32,
  },
  fontWeight: {
    regular: '400' as const,
    medium: '500' as const,
    semiBold: '600' as const,
    bold: '700' as const,
  },
} as const;

export type ThemeColors = keyof typeof Theme.colors;
export type ThemeSpacing = keyof typeof Theme.spacing;
